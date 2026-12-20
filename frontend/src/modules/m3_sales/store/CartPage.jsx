import { productImage } from '../../../components/productImage.js';
import InvoiceRequest from '../InvoiceRequest.jsx';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Card, Field } from '../../../components/ui.jsx';
import { rm } from '../../../hooks/useApi.js';
import { useCart } from '../../../context/cart.js';
import { useAuth } from '../../../context/auth.js';
import { ROLE } from '../../../context/auth.js';
import { api } from '../../../api/client.js';

// MODULE 3 — Cart + checkout. Flask creates a pending order and simulates payment.
import { BANKS, cartSignature, paymentDeadline } from './payment.js';

function savedAddress(row) {
  return { id: row.id, recipient_name: row.recipient_name, line1: row.address_line,
    line2: '', city: row.city, state: row.state, postcode: row.postcode, phone: row.phone };
}

export default function CartPage() {
  const { items, setQty, remove, clear, total, unitPrice } = useCart();
  const { user } = useAuth();
  const nav = useNavigate();
  const [step, setStep] = useState('cart'); // cart -> pay -> done
  const [deadline, setDeadline] = useState(0);
  const [bank, setBank] = useState('');
  const [delivery, setDelivery] = useState('PICKUP');
  const [address, setAddress] = useState({ recipient_name: user?.full_name ?? '', line1: '', line2: '', city: '', state: '', postcode: '', phone: user?.phone ?? '' });
  const [wallet, setWallet] = useState(undefined);
  const [pointsInput, setPointsInput] = useState('');
  const maxPoints = Math.max(0, Math.min(wallet ?? 0, Math.round(total * 100)));
  const redeem = Number(pointsInput);
  const invalidPoints = !Number.isSafeInteger(redeem) || redeem < 0 || redeem > maxPoints;
  const [savedAddresses, setSavedAddresses] = useState([]);
  const [orderId, setOrderId] = useState(null);
  const [pendingOrderId, setPendingOrderId] = useState(null);
  const [buyer, setBuyer] = useState(null);
  const missingBuyer = buyer && (!buyer.name.trim() || !buyer.tin.trim());
  const [busy, setBusy] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');
  useEffect(() => {
    if (step !== 'pay' || !deadline) return;
    const timer = window.setTimeout(() => {
      setPendingOrderId(null);
      setBank('');
      setStep('cart');
      setCheckoutError('The payment window expired. Place a new order to try again.');
    }, Math.max(0, deadline - Date.now()));
    return () => window.clearTimeout(timer);
  }, [step, deadline]);
  const shippingFee = delivery === 'COURIER' ? 10 : 0;
  const due = (Math.round(total * 100) + shippingFee * 100 - (invalidPoints ? 0 : redeem)) / 100;
  useEffect(() => {
    if (user?.role_id !== ROLE.CUSTOMER || step !== 'cart') return;
    let active = true;
    api.get('/users/me/points').then(data => { if (active) setWallet(Number(data.balance ?? 0)); })
      .catch(() => { if (active) setWallet(null); });
    return () => { active = false; };
  }, [user?.id, user?.role_id, step]);
  const addressComplete = address.recipient_name.trim() && address.line1.trim().length >= 5 && address.city.trim() && address.state && /^\d{5}$/.test(address.postcode.trim()) && /^[0-9]{8,15}$/.test(address.phone.replace(/\D/g, ''));
  const shippingAddress = [address.recipient_name, address.line1, address.line2, `${address.postcode} ${address.city}`, address.state].map((part) => part.trim()).filter(Boolean).join(', ');

  useEffect(() => {
    if (user?.role_id !== ROLE.CUSTOMER) return undefined;
    let active = true;
    api.get('/users/me/addresses').then((rows) => {
      if (!active || !Array.isArray(rows)) return;
      setSavedAddresses(rows);
      const preferred = rows.find((row) => row.is_default) ?? rows[0];
      if (preferred) setAddress(current => current.edited ? current : savedAddress(preferred));
    }).catch(() => {});
    return () => { active = false; };
  }, [user?.id, user?.role_id]);

  const pay = async () => {
    setBusy(true);
    setCheckoutError('');
    try {
      let checkoutOrderId = pendingOrderId;
      if (!checkoutOrderId) {
        if (delivery === 'COURIER' && !addressComplete) throw new Error('Complete the delivery address and phone number before paying.');
        const order = await api.post('/orders', {
          order_type: 'ONLINE', expected_total_sen: Math.round(due * 100), redeemed_points: redeem, invoice_request: buyer, delivery_method: delivery, payment_method: 'FPX',
          ...(delivery === 'COURIER' ? { shipping_address: shippingAddress, shipping_phone: address.phone.trim() } : {}),
          items: items.map((i) => ({ product_id: i.product.id, quantity: i.quantity, selected_options: i.selected_options })),
        });
        checkoutOrderId = order.id;
        setPendingOrderId(checkoutOrderId);
        setDeadline(paymentDeadline(order) || Date.now() + 180000);
        try {
          sessionStorage.setItem('checkout-' + user.id, JSON.stringify({ id: order.id, cart: cartSignature(items) }));
        } catch { /* Payment can continue without browser storage. */ }
        setStep('pay');
        return;
      }
      await api.post(`/orders/${checkoutOrderId}/simulate-payment`, { bank: due === 0 ? 'POINTS' : bank });
      setOrderId(checkoutOrderId);
      setPendingOrderId(null);
      clear();
      try { sessionStorage.removeItem('checkout-' + user.id); } catch { /* Storage unavailable. */ }
      setStep('done');
    } catch (error) {
      setCheckoutError(error.message || 'Checkout could not be completed. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const backToCart = async () => {
    setBusy(true);
    setCheckoutError('');
    try {
      if (pendingOrderId) {
        await api.post(`/orders/${pendingOrderId}/cancel`, {});
        setPendingOrderId(null);
      }
      setStep('cart');
    } catch (error) {
      setCheckoutError(error.message || 'The pending checkout could not be cancelled. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  if (step === 'done') return (
    <Card className="center" title="">
      <div style={{ fontSize: 44 }}>✅</div>
      <h1>Demo payment complete</h1>
      <p className="muted">{bank ? `Simulated payment via ${bank} is confirmed.` : 'Payment with points is confirmed.'} Your order is now processing while the seller prepares it. {delivery === 'PICKUP' ? 'Check your inbox for the ready-for-pickup notice before coming to the shop.' : 'Check My Orders for the tracking number after the seller ships it.'} No live bank charge or LHDN submission occurred.</p>
      <p className="mono">Order ref: ORD-{orderId}</p>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
        <Link className="btn" to={`/shop/book?order=${orderId}`}>Book installation</Link>
        <Link className="btn" to={`/shop/book?trade=1&order=${orderId}`}>Book trade-in inspection</Link>
        <Link to={`/shop/receipts/${orderId}`} className="btn">View receipt</Link>
        <Link to="/shop/orders" className="btn btn-ghost">View my orders</Link>
        <Link to="/shop" className="btn btn-ghost">Continue shopping</Link>
      </div>
    </Card>
  );

  if (!items.length) return <Card title="Your cart"><p className="muted">Cart is empty. <Link to="/shop" className="link-btn">Browse parts</Link></p></Card>;

  return (
    <div className="grid grid-2-1" style={{ alignItems: 'start' }}>
      <Card title={step === 'cart' ? 'Your cart' : 'Simulated FPX checkout'}>
        {checkoutError && <p className="booking-error" role="alert">{checkoutError}</p>}
        {step === 'cart' && items.map((i) => (
          <div key={i.key} className="cart-line">
            <div className="cart-item-info">
              {productImage(i.product) && <img src={productImage(i.product)} alt="" width="56" height="56" />}
              <strong>{i.product.name}</strong><div className="muted">{Object.entries(i.selected_options ?? {}).map(([key, value]) => `${key}: ${value}`).join(' · ') || 'Standard option'}</div><div className="muted">{rm(unitPrice(i.product))} each{unitPrice(i.product) < Number(i.product.selling_price) && <s className="product-old-price">{rm(i.product.selling_price)}</s>}</div></div>
            <div className="qty">
              <button onClick={() => (i.quantity === 1 ? remove(i.key) : setQty(i.key, i.quantity - 1))}>−</button>
              <span>{i.quantity}</span>
              <button onClick={() => setQty(i.key, i.quantity + 1)}>+</button>
            </div>
            <strong>{rm(unitPrice(i.product) * i.quantity)}</strong>
          </div>
        ))}
        {step === 'pay' && due > 0 && (
          <>
            <p className="muted" style={{ marginTop: 0 }}>Waiting to pay. Choose a demo bank and confirm within 3 minutes.</p>
            <div className="pay-methods">
              {BANKS.map((b) => <button key={b} className={`pay-opt ${bank === b ? 'active' : ''}`} onClick={() => setBank(b)}>{b}</button>)}
            </div>
          </>
        )}
      </Card>

      <Card title="Summary">
        <Field label="Delivery">
          <select value={delivery} onChange={(e) => setDelivery(e.target.value)} disabled={step !== 'cart'}>
            <option value="PICKUP">Self pick-up at shop (free)</option>
            <option value="COURIER">Courier (RM 10.00)</option>
          </select>
        </Field>
        {delivery === 'COURIER' && <div className="checkout-address">
          <h3>Delivery address</h3>
          {savedAddresses.length > 0 && <Field label="Use a saved address">
            <select disabled={step !== 'cart'} value={address.id ?? ''} onChange={event => {
              const row = savedAddresses.find(entry => entry.id === Number(event.target.value));
              if (row) setAddress(savedAddress(row));
            }}>
              <option value="" disabled>Custom address</option>
              {savedAddresses.map(row => <option key={row.id} value={row.id}>{row.label}{row.is_default ? ' · Default' : ''} — {row.postcode} {row.city}</option>)}
            </select>
          </Field>}
          <Field label="Recipient *"><input required disabled={step !== 'cart'} autoComplete="name" value={address.recipient_name} onChange={e => setAddress({ ...address, id: null, edited: true, recipient_name: e.target.value })} /></Field>
          <Field label="Address line 1 *"><input required disabled={step !== 'cart'} autoComplete="address-line1" value={address.line1} onChange={(e) => setAddress({ ...address, id: null, edited: true, line1: e.target.value })} placeholder="House or unit number, street" /></Field>
          <Field label="Address line 2"><input disabled={step !== 'cart'} autoComplete="address-line2" value={address.line2} onChange={(e) => setAddress({ ...address, id: null, edited: true, line2: e.target.value })} placeholder="Apartment, building, area (optional)" /></Field>
          <div className="form-grid"><Field label="Postcode *"><input required disabled={step !== 'cart'} inputMode="numeric" autoComplete="postal-code" maxLength={5} pattern="\d{5}" value={address.postcode} onChange={(e) => setAddress({ ...address, id: null, edited: true, postcode: e.target.value.replace(/\D/g, '').slice(0, 5) })} /></Field><Field label="City *"><input required disabled={step !== 'cart'} autoComplete="address-level2" value={address.city} onChange={(e) => setAddress({ ...address, id: null, edited: true, city: e.target.value })} /></Field></div>
          <Field label="State *"><select required disabled={step !== 'cart'} autoComplete="address-level1" value={address.state} onChange={(e) => setAddress({ ...address, id: null, edited: true, state: e.target.value })}><option value="">Select state</option>{['Johor', 'Kedah', 'Kelantan', 'Kuala Lumpur', 'Labuan', 'Melaka', 'Negeri Sembilan', 'Pahang', 'Penang', 'Perak', 'Perlis', 'Putrajaya', 'Sabah', 'Sarawak', 'Selangor', 'Terengganu'].map((state) => <option key={state}>{state}</option>)}</select></Field>
          <Field label="Contact phone *"><input required disabled={step !== 'cart'} autoComplete="tel" type="tel" value={address.phone} onChange={(e) => setAddress({ ...address, id: null, edited: true, phone: e.target.value })} /></Field>
        </div>}
        {step === 'cart' && <InvoiceRequest buyer={buyer} setBuyer={setBuyer} defaultName={user?.full_name} />}
        {user?.role_id === ROLE.CUSTOMER && step === 'cart' && <fieldset className="invoice-request">
          <legend>X-One points</legend><small>{wallet === undefined ? 'Loading balance…' : wallet === null ? 'Balance unavailable' : `${wallet} points in your account`} · 100 points = RM 1</small>
          <Field label="Points to use"><input type="number" min="0" step="1" max={maxPoints} value={pointsInput} placeholder="0"
            disabled={wallet == null} onChange={e => setPointsInput(e.target.value)} /></Field>
          <button className="btn btn-ghost" disabled={!maxPoints} onClick={() => setPointsInput(String(maxPoints))}>Use maximum ({maxPoints})</button>
          {invalidPoints && <span role="alert">Choose between 0 and {maxPoints} whole points.</span>}
        </fieldset>}
        <div className="totals">
          <div><span className="muted">Items</span><span>{rm(total)}</span></div>
          <div><span className="muted">Delivery</span><span>{rm(shippingFee)}</span></div>
          {redeem > 0 && !invalidPoints && <div><span>Points discount ({redeem} pts)</span><span>−{rm(redeem / 100)}</span></div>}
          <div className="grand"><span>Total</span><span>{rm(due)}</span></div>
        </div>
        {!user && <p className="badge badge-amber">Log in to check out</p>}
        {step === 'cart'
          ? <button className="btn btn-block" disabled={busy || invalidPoints || missingBuyer || !user || (delivery === 'COURIER' && !addressComplete)} onClick={pay}>Place order</button>
          : <><button className="btn btn-block" disabled={(due > 0 && !bank) || busy} onClick={pay}>{busy ? 'Processing…' : due === 0 ? 'Confirm points payment' : `Confirm demo payment ${rm(due)}`}</button>
              <button className="btn btn-ghost btn-block" style={{ marginTop: 8 }} disabled={busy} onClick={backToCart}>Back to cart</button></>}
        {!user && <button className="btn btn-ghost btn-block" style={{ marginTop: 8 }} onClick={() => nav('/login')}>Log in</button>}
      </Card>
    </div>
  );
}
