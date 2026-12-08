import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PageHeader, Card, Badge } from '../../components/ui.jsx';
import { useApi, rm } from '../../hooks/useApi.js';
import { api } from '../../api/client.js';
import { useCart } from '../../context/cart.js';
import { useAuth } from '../../context/auth.js';

// MODULE 3 — POS (Irfan Afham)
// Creates `orders` (order_type='POS') + `order_items`, then issues an e-invoice.
const ICON = { 1: '⛓️', 2: '🛑', 3: '💨', 4: '🛢️', 5: '🛞' };
const PAY_METHODS = [
  { id: 'CASH', label: 'Cash' },
  { id: 'DUITNOW', label: 'DuitNow QR' },
  { id: 'CARD', label: 'Card' },
];

export default function POSPage() {
  const { user } = useAuth();
  const nav = useNavigate();
  const [products] = useApi('/products');
  const [categories] = useApi('/categories');
  const { items, add, setQty, remove, clear, total } = useCart();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [pay, setPay] = useState('CASH');
  const [cashGiven, setCashGiven] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const shown = products.filter((p) => p.is_active && (!cat || p.category_id === Number(cat)) && `${p.name} ${p.sku}`.toLowerCase().includes(q.toLowerCase()));
  const change = pay === 'CASH' && cashGiven ? Number(cashGiven) - total : null;
  const cashPaymentValid = pay !== 'CASH' || (cashGiven !== '' && Number.isFinite(Number(cashGiven)) && Number(cashGiven) >= total);

  const checkout = async () => {
    if (pay === 'CASH' && !cashPaymentValid) {
      setError('Cash received must cover the sale total.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const order = await api.post('/orders', {
        order_type: 'POS', payment_method: pay,
        items: items.map((i) => ({ product_id: i.product.id, quantity: i.quantity, selected_options: i.selected_options })),
      });
      clear();
      nav(`/admin/e-invoices/new?order=${order.id}`);
    } catch (cause) {
      setError(cause.message || 'Could not record the payment. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader title="Point of Sale" subtitle={`Cashier: ${user.full_name}`} />
      <div className="pos">
        <div>
          <div className="toolbar">
            <input autoFocus placeholder="Search part or scan SKU…" value={q} onChange={(e) => setQ(e.target.value)} />
            <select value={cat} onChange={(e) => setCat(e.target.value)}>
              <option value="">All categories</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div className="product-grid">
            {shown.map((p) => (
              <button key={p.id} className="product-tile" disabled={p.stock_qty === 0} onClick={() => add(p)}>
                <div className="product-thumb">{ICON[p.category_id] ?? '🔧'}</div>
                <strong>{p.name}</strong>
                <span className="mono muted">{p.sku}</span>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className="price">{rm(p.selling_price)}</span>
                  <Badge tone={p.stock_qty === 0 ? 'red' : p.stock_qty <= p.reorder_level ? 'amber' : 'grey'}>{p.stock_qty} left</Badge>
                </div>
              </button>
            ))}
          </div>
        </div>

        <Card title="Current sale" className="cart-panel" actions={items.length > 0 && <button className="link-btn danger" onClick={clear}>Clear</button>}>
          {error && <p className="booking-error" role="alert">{error}</p>}
          {items.length === 0 && <p className="muted center">Tap a part to add it.</p>}
          {items.map((i) => (
            <div key={i.key} className="cart-line">
              <div><strong>{i.product.name}</strong><div className="muted">{Object.entries(i.selected_options ?? {}).map(([key, value]) => `${key}: ${value}`).join(' · ') || 'Standard option'}</div><div className="muted">{rm(i.product.selling_price)}</div></div>
              <div className="qty">
                <button onClick={() => (i.quantity === 1 ? remove(i.key) : setQty(i.key, i.quantity - 1))}>−</button>
                <span>{i.quantity}</span>
                <button onClick={() => setQty(i.key, i.quantity + 1)}>+</button>
              </div>
              <strong>{rm(i.product.selling_price * i.quantity)}</strong>
            </div>
          ))}
          <div className="totals">
            <div><span className="muted">Subtotal</span><span>{rm(total)}</span></div>
            <div><span className="muted">SST (0% on parts)</span><span>{rm(0)}</span></div>
            <div className="grand"><span>Total</span><span>{rm(total)}</span></div>
          </div>
          <div className="pay-methods">
            {PAY_METHODS.map((m) => <button key={m.id} className={`pay-opt ${pay === m.id ? 'active' : ''}`} onClick={() => setPay(m.id)}>{m.label}</button>)}
          </div>
          {pay === 'CASH' && (
            <div className="totals" style={{ paddingTop: 0 }}>
              <input type="number" min={total.toFixed(2)} step="0.01" placeholder="Cash received (RM)" value={cashGiven} onChange={(e) => setCashGiven(e.target.value)} />
              {change !== null && <div><span className="muted">Change</span><strong style={{ color: change < 0 ? 'var(--red)' : 'var(--green)' }}>{rm(change)}</strong></div>}
            </div>
          )}
          <button className="btn btn-block" disabled={!items.length || busy || !cashPaymentValid} onClick={checkout}>
            {busy ? 'Processing…' : `Record payment ${rm(total)} & issue e-invoice`}
          </button>
        </Card>
      </div>
    </>
  );
}
