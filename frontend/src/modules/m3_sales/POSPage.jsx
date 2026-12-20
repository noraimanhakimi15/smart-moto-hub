import { productImage } from '../../components/productImage.js';
import InvoiceRequest from './InvoiceRequest.jsx';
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
  const { items, add, setQty, remove, clear, total, unitPrice } = useCart();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [pay, setPay] = useState('CASH');
  const [cashGiven, setCashGiven] = useState('');
  const [buyer, setBuyer] = useState(null);
  const missingBuyer = buyer && (!buyer.name.trim() || !buyer.tin.trim());
  const [busy, setBusy] = useState(false);

  const shown = products.filter((p) => p.is_active && (!cat || p.category_id === Number(cat)) && `${p.name} ${p.sku}`.toLowerCase().includes(q.toLowerCase()));
  // Compare money in whole sen: summing prices in RM can leave a total like 65.30000000000001.
  const due = Math.round(total * 100);
  const given = Math.round(Number(cashGiven) * 100);
  const change = pay === 'CASH' && cashGiven ? (given - due) / 100 : null;
  const count = items.reduce((sum, i) => sum + i.quantity, 0);
  const choose = (line, name, value) => {
    remove(line.key);
    add(line.product, line.quantity, { ...line.selected_options, [name]: value });
  };

  const checkout = async () => {
    setBusy(true);
    try {
      const order = await api.post('/orders', {
        order_type: 'POS', expected_total_sen: due, invoice_request: buyer, payment_method: pay,
        items: items.map((i) => ({ product_id: i.product.id, quantity: i.quantity, selected_options: i.selected_options })),
      });
      clear();
      nav(`/admin/receipts/${order.id}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader module="Module 3" title="Point of Sale" subtitle={`Cashier: ${user.full_name}`} />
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
                <div className="product-thumb">{productImage(p) ? <img src={productImage(p)} alt="" loading="lazy" /> : ICON[p.category_id] ?? '🔧'}</div>
                <strong>{p.name}</strong>
                <span className="mono muted">{p.sku}</span>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className="price">{rm(unitPrice(p))}{unitPrice(p) < Number(p.selling_price) && <s className="product-old-price">{rm(p.selling_price)}</s>}</span>
                  <Badge tone={p.stock_qty === 0 ? 'red' : p.stock_qty <= p.reorder_level ? 'amber' : 'grey'}>{p.stock_qty} left</Badge>
                </div>
              </button>
            ))}
          </div>
          {products.length > 0 && !shown.length && <p className="muted">No parts match.</p>}
        </div>

        <Card title="Current sale" className="cart-panel" actions={items.length > 0 && <button className="link-btn danger" onClick={clear}>Clear</button>}>
          {items.length === 0 && <p className="cart-empty">Tap a part to add it to the sale.</p>}
          {items.map((i) => (
            <div key={i.key} className="cart-line">
              <div><strong>{i.product.name}</strong>{Object.entries(i.product.variant_options ?? {}).map(([name, values]) => values.length > 1
                ? <select key={name} className="line-option" aria-label={`${name} for ${i.product.name}`} value={i.selected_options?.[name]} onChange={(e) => choose(i, name, e.target.value)}>{values.map((value) => <option key={value}>{value}</option>)}</select>
                : <div key={name} className="muted">{name}: {values[0]}</div>)}<div className="muted">{rm(unitPrice(i.product))}</div></div>
              <div className="qty">
                <button aria-label={`Remove one ${i.product.name}`} onClick={() => (i.quantity === 1 ? remove(i.key) : setQty(i.key, i.quantity - 1))}>−</button>
                <span>{i.quantity}</span>
                <button aria-label={`Add one ${i.product.name}`} disabled={i.quantity >= i.product.stock_qty} onClick={() => setQty(i.key, i.quantity + 1)}>+</button>
              </div>
              <strong>{rm(unitPrice(i.product) * i.quantity)}</strong>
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
              <input type="number" min="0" step="0.01" aria-label="Cash received (RM)" placeholder="Cash received (RM)" value={cashGiven} onChange={(e) => setCashGiven(e.target.value)} />
              {change !== null && <div><span className="muted">Change</span><strong style={{ color: change < 0 ? 'var(--red)' : 'var(--green)' }}>{change < 0 ? `${rm(-change)} short` : rm(change)}</strong></div>}
            </div>
          )}
          <InvoiceRequest buyer={buyer} setBuyer={setBuyer} />
          <button className="btn btn-block" disabled={missingBuyer || !items.length || busy || (pay === 'CASH' && (!cashGiven || given < due))} onClick={checkout}>
            {busy ? 'Processing…' : `Charge ${rm(total)}`}
          </button>
        </Card>
      </div>
      {count > 0 && <button type="button" className="pos-jump" onClick={() => document.querySelector('.cart-panel')?.scrollIntoView({ behavior: 'smooth' })}><span>{count} item{count === 1 ? '' : 's'} in this sale</span><strong>{rm(total)}</strong></button>}
    </>
  );
}
