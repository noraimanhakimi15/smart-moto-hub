import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '../../../components/ui.jsx';
import { useApi, rm } from '../../../hooks/useApi.js';
import { useCart } from '../../../context/cart.js';

// MODULE 3 — Online catalogue. "Fit finder" filters by product_compatibility.
const ICON = { 1: '⛓️', 2: '🛑', 3: '💨', 4: '🛢️', 5: '🛞' };

export default function ShopPage() {
  const [products] = useApi('/products');
  const [categories] = useApi('/categories');
  const [models] = useApi('/motorcycle-models');
  const [compat] = useApi('/product-compatibility');
  const { add, items } = useCart();
  const [model, setModel] = useState('');
  const [cat, setCat] = useState('');
  const [q, setQ] = useState('');

  const fitIds = model ? compat.filter((c) => c.motorcycle_model_id === Number(model)).map((c) => c.product_id) : null;
  const shown = products.filter((p) => p.is_active && (!fitIds || fitIds.includes(p.id)) && (!cat || p.category_id === Number(cat)) && p.name.toLowerCase().includes(q.toLowerCase()));
  const m = models.find((x) => x.id === Number(model));
  const inCart = (id) => items.find((i) => i.product.id === id)?.quantity ?? 0;

  return (
    <>
      <div className="hero-banner">
        <div>
          <h2>Find parts that fit your bike</h2>
          <p>Pick your model to filter compatible parts. Checkout is a payment simulation; no bank is charged.</p>
        </div>
        <div className="fit-finder">
          <select value={model} onChange={(e) => setModel(e.target.value)}>
            <option value="">Select your motorcycle…</option>
            {models.map((x) => <option key={x.id} value={x.id}>{x.brand} {x.model} ({x.year_from}–{x.year_to ?? 'present'})</option>)}
          </select>
          <Link to="/shop/ask" className="btn" style={{ whiteSpace: 'nowrap' }}>Parts assistant</Link>
        </div>
      </div>

      <div className="toolbar">
        <input placeholder="Search parts…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={cat} onChange={(e) => setCat(e.target.value)}>
          <option value="">All categories</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        {m && <Badge tone="accent">Showing parts for {m.brand} {m.model}</Badge>}
      </div>

      <div className="product-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))' }}>
        {shown.map((p) => (
          <div key={p.id} className="product-tile" style={{ cursor: 'default' }}>
            <div className="product-thumb" style={{ height: 120, fontSize: 40 }}>{ICON[p.category_id]}</div>
            <strong>{p.name}</strong>
            <span className="muted" style={{ fontSize: 12.5 }}>{p.description}</span>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="price" style={{ fontSize: 16 }}>{rm(p.selling_price)}</span>
              {p.stock_qty === 0 ? <Badge tone="red">Out of stock</Badge> : p.stock_qty <= p.reorder_level ? <Badge tone="amber">Only {p.stock_qty} left</Badge> : <Badge tone="green">In stock</Badge>}
            </div>
            <button className="btn btn-block" disabled={p.stock_qty === 0} onClick={() => add(p)}>
              {inCart(p.id) ? `In cart (${inCart(p.id)}) · Add more` : 'Add to cart'}
            </button>
          </div>
        ))}
        {shown.length === 0 && <p className="muted">No parts match. Try the parts assistant or broaden your search.</p>}
      </div>
    </>
  );
}
