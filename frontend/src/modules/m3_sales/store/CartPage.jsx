import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Card, Field } from '../../../components/ui.jsx';
import { rm } from '../../../hooks/useApi.js';
import { useCart } from '../../../context/cart.js';
import { useAuth } from '../../../context/auth.js';
import { api } from '../../../api/client.js';

// MODULE 3 — Cart + checkout. Flask creates a pending order and simulates payment.
const BANKS = ['Maybank2u', 'CIMB Clicks', 'Bank Islam', 'RHB Now', 'Public Bank', 'BSN'];

export default function CartPage() {
  const { items, setQty, remove, clear, total } = useCart();
  const { user } = useAuth();
  const nav = useNavigate();
  const [step, setStep] = useState('cart'); // cart -> pay -> done
  const [bank, setBank] = useState('');
  const [delivery, setDelivery] = useState('PICKUP');
  const [address, setAddress] = useState({ line1: '', line2: '', city: '', state: '', postcode: '', phone: user?.phone ?? '' });
  const [orderId, setOrderId] = useState(null);
  const [pendingOrderId, setPendingOrderId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');
  const shippingFee = delivery === 'COURIER' ? 10 : 0;
  const addressComplete = address.line1.trim().length >= 5 && address.city.trim() && address.state && /^\d{5}$/.test(address.postcode.trim()) && address.phone.trim();
  const shippingAddress = [address.line1, address.line2, `${address.postcode} ${address.city}`, address.state].map((part) => part.trim()).filter(Boolean).join(', ');

  const pay = async () => {
    setBusy(true);
    setCheckoutError('');
    try {
      let checkoutOrderId = pendingOrderId;
      if (!checkoutOrderId) {
        if (delivery === 'COURIER' && !addressComplete) throw new Error('Complete the delivery address and phone number before paying.');
        const order = await api.post('/orders', {
          order_type: 'ONLINE', delivery_method: delivery, payment_method: 'FPX',
          ...(delivery === 'COURIER' ? { shipping_address: shippingAddress, shipping_phone: address.phone.trim() } : {}),
          items: items.map((i) => ({ product_id: i.product.id, quantity: i.quantity, selected_options: i.selected_options })),
        });
        checkoutOrderId = order.id;
        setPendingOrderId(checkoutOrderId);
      }
      await api.post(`/orders/${checkoutOrderId}/simulate-payment`, { bank });
      setOrderId(checkoutOrderId);
      setPendingOrderId(null);
      clear();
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
      <p className="muted">Simulated FPX payment via {bank} is confirmed. Your order is now processing while the seller prepares it. For courier delivery, check My Orders for the tracking number after the seller ships it. No live bank charge or LHDN submission occurred.</p>
      <p className="mono">Order ref: ORD-{orderId}</p>
      <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
        <Link to="/shop/orders" className="btn">View my orders</Link>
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
            <div><strong>{i.product.name}</strong><div className="muted">{Object.entries(i.selected_options ?? {}).map(([key, value]) => `${key}: ${value}`).join(' · ') || 'Standard option'}</div><div className="muted">{rm(i.product.selling_price)} each</div></div>
            <div className="qty">
              <button onClick={() => (i.quantity === 1 ? remove(i.key) : setQty(i.key, i.quantity - 1))}>−</button>
              <span>{i.quantity}</span>
              <button onClick={() => setQty(i.key, i.quantity + 1)}>+</button>
            </div>
            <strong>{rm(i.product.selling_price * i.quantity)}</strong>
          </div>
        ))}
        {step === 'pay' && (
          <>
            <p className="muted" style={{ marginTop: 0 }}>Choose a bank to simulate a successful FPX sandbox payment.</p>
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
          <Field label="Address line 1 *"><input required disabled={step !== 'cart'} autoComplete="address-line1" value={address.line1} onChange={(e) => setAddress({ ...address, line1: e.target.value })} placeholder="House or unit number, street" /></Field>
          <Field label="Address line 2"><input disabled={step !== 'cart'} autoComplete="address-line2" value={address.line2} onChange={(e) => setAddress({ ...address, line2: e.target.value })} placeholder="Apartment, building, area (optional)" /></Field>
          <div className="form-grid"><Field label="Postcode *"><input required disabled={step !== 'cart'} inputMode="numeric" autoComplete="postal-code" maxLength={5} pattern="\d{5}" value={address.postcode} onChange={(e) => setAddress({ ...address, postcode: e.target.value.replace(/\D/g, '').slice(0, 5) })} /></Field><Field label="City *"><input required disabled={step !== 'cart'} autoComplete="address-level2" value={address.city} onChange={(e) => setAddress({ ...address, city: e.target.value })} /></Field></div>
          <Field label="State *"><select required disabled={step !== 'cart'} autoComplete="address-level1" value={address.state} onChange={(e) => setAddress({ ...address, state: e.target.value })}><option value="">Select state</option>{['Johor', 'Kedah', 'Kelantan', 'Kuala Lumpur', 'Labuan', 'Melaka', 'Negeri Sembilan', 'Pahang', 'Penang', 'Perak', 'Perlis', 'Putrajaya', 'Sabah', 'Sarawak', 'Selangor', 'Terengganu'].map((state) => <option key={state}>{state}</option>)}</select></Field>
          <Field label="Contact phone *"><input required disabled={step !== 'cart'} autoComplete="tel" type="tel" value={address.phone} onChange={(e) => setAddress({ ...address, phone: e.target.value })} /></Field>
        </div>}
        <div className="totals">
          <div><span className="muted">Items</span><span>{rm(total)}</span></div>
          <div><span className="muted">Delivery</span><span>{rm(shippingFee)}</span></div>
          <div className="grand"><span>Total</span><span>{rm(total + shippingFee)}</span></div>
        </div>
        {!user && <p className="badge badge-amber">Log in to check out</p>}
        {step === 'cart'
          ? <button className="btn btn-block" disabled={!user || (delivery === 'COURIER' && !addressComplete)} onClick={() => setStep('pay')}>Continue to payment</button>
          : <><button className="btn btn-block" disabled={!bank || busy} onClick={pay}>{busy ? 'Processing…' : `Simulate FPX payment ${rm(total + shippingFee)}`}</button>
              <button className="btn btn-ghost btn-block" style={{ marginTop: 8 }} disabled={busy} onClick={backToCart}>Back to cart</button></>}
        {!user && <button className="btn btn-ghost btn-block" style={{ marginTop: 8 }} onClick={() => nav('/login')}>Log in</button>}
      </Card>
    </div>
  );
}
