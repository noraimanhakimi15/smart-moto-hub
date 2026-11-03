import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Card, Field } from '../../../components/ui.jsx';
import { rm } from '../../../hooks/useApi.js';
import { useCart } from '../../../context/cart.js';
import { useAuth } from '../../../context/auth.js';
import { api } from '../../../api/client.js';

// MODULE 3 — Cart + checkout. Real version: Flask creates the order (PENDING),
// calls the payment gateway sandbox (ToyyibPay/Stripe FPX), and the callback sets it to PAID.
const BANKS = ['Maybank2u', 'CIMB Clicks', 'Bank Islam', 'RHB Now', 'Public Bank', 'BSN'];

export default function CartPage() {
  const { items, setQty, remove, clear, total } = useCart();
  const { user } = useAuth();
  const nav = useNavigate();
  const [step, setStep] = useState('cart'); // cart -> pay -> done
  const [bank, setBank] = useState('');
  const [delivery, setDelivery] = useState('PICKUP');
  const [orderId, setOrderId] = useState(null);
  const shipping = delivery === 'COURIER' ? 10 : 0;

  const pay = async () => {
    const o = await api.post('/orders', {
      customer_id: user.id, staff_id: null, order_type: 'ONLINE', status: 'PAID', payment_method: 'FPX', total_amount: total + shipping,
      items: items.map((i) => ({ product_id: i.product.id, quantity: i.quantity, unit_price: i.product.selling_price, unit_cost: i.product.cost_price })),
    });
    setOrderId(o.id);
    clear();
    setStep('done');
  };

  if (step === 'done') return (
    <Card className="center" title="">
      <div style={{ fontSize: 44 }}>✅</div>
      <h1>Payment successful</h1>
      <p className="muted">FPX via {bank} (sandbox). Your e-invoice has been emailed — no paper receipt needed.</p>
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
      <Card title={step === 'cart' ? 'Your cart' : 'Pay with FPX (online banking)'}>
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
            <p className="muted" style={{ marginTop: 0 }}>Choose your bank. You'll be redirected to the gateway (sandbox in this project).</p>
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
          : <><button className="btn btn-block" disabled={!bank} onClick={pay}>Pay {rm(total + shipping)}</button>
              <button className="btn btn-ghost btn-block" style={{ marginTop: 8 }} onClick={() => setStep('cart')}>Back</button></>}
        {!user && <button className="btn btn-ghost btn-block" style={{ marginTop: 8 }} onClick={() => nav('/login')}>Log in</button>}
      </Card>
    </div>
  );
}
