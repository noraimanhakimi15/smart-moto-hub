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
  const [orderId, setOrderId] = useState(null);
  const [pendingOrderId, setPendingOrderId] = useState(null);
  const [busy, setBusy] = useState(false);
  const shipping = delivery === 'COURIER' ? 10 : 0;

  const pay = async () => {
    setBusy(true);
    try {
      let checkoutOrderId = pendingOrderId;
      if (!checkoutOrderId) {
        const order = await api.post('/orders', {
          order_type: 'ONLINE', delivery_method: delivery, payment_method: 'FPX',
          items: items.map((i) => ({ product_id: i.product.id, quantity: i.quantity })),
        });
        checkoutOrderId = order.id;
        setPendingOrderId(checkoutOrderId);
      }
      await api.post(`/orders/${checkoutOrderId}/simulate-payment`, { bank });
      setOrderId(checkoutOrderId);
      setPendingOrderId(null);
      clear();
      setStep('done');
    } finally {
      setBusy(false);
    }
  };

  const backToCart = async () => {
    setBusy(true);
    try {
      if (pendingOrderId) {
        await api.post(`/orders/${pendingOrderId}/cancel`, {});
        setPendingOrderId(null);
      }
      setStep('cart');
    } finally {
      setBusy(false);
    }
  };

  if (step === 'done') return (
    <Card className="center" title="">
      <div style={{ fontSize: 44 }}>✅</div>
      <h1>Demo payment complete</h1>
      <p className="muted">Simulated FPX sandbox payment via {bank}. A demo e-invoice was generated; no live bank charge or LHDN submission occurred.</p>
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
        {step === 'cart' && items.map((i) => (
          <div key={i.product.id} className="cart-line">
            <div><strong>{i.product.name}</strong><div className="muted">{rm(i.product.selling_price)} each</div></div>
            <div className="qty">
              <button onClick={() => (i.quantity === 1 ? remove(i.product.id) : setQty(i.product.id, i.quantity - 1))}>−</button>
              <span>{i.quantity}</span>
              <button onClick={() => setQty(i.product.id, i.quantity + 1)}>+</button>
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
        <div className="totals">
          <div><span className="muted">Items</span><span>{rm(total)}</span></div>
          <div><span className="muted">Delivery</span><span>{rm(shipping)}</span></div>
          <div className="grand"><span>Total</span><span>{rm(total + shipping)}</span></div>
        </div>
        {!user && <p className="badge badge-amber">Log in to check out</p>}
        {step === 'cart'
          ? <button className="btn btn-block" disabled={!user} onClick={() => setStep('pay')}>Checkout</button>
          : <><button className="btn btn-block" disabled={!bank || busy} onClick={pay}>{busy ? 'Processing…' : `Simulate FPX payment ${rm(total + shipping)}`}</button>
              <button className="btn btn-ghost btn-block" style={{ marginTop: 8 }} disabled={busy} onClick={backToCart}>Back to cart</button></>}
        {!user && <button className="btn btn-ghost btn-block" style={{ marginTop: 8 }} onClick={() => nav('/login')}>Log in</button>}
      </Card>
    </div>
  );
}
