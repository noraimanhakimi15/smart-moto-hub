import { useState } from 'react';
import { PageHeader, Table, Badge, Modal, Field, StatCard } from '../../components/ui.jsx';
import { useApi, rm } from '../../hooks/useApi.js';
import { api } from '../../api/client.js';
import { ask, showError, toast } from '../../components/dialog.js';
import { ROLE, useAuth } from '../../context/auth.js';

// MODULE 2 — Inventory & Stock Management (Nor Aiman Hakimi)
// CRUD on `products` + `product_compatibility`. Report: real-time inventory status & stock value.
const EMPTY = { sku: '', name: '', description: '', category_id: '', supplier_id: '', cost_price: 0, selling_price: 0, promo_price: '', is_featured: false, is_new_arrival: false, stock_qty: 0, reorder_level: 0, image_url: '', catalog_source: '', variant_group: '', variant_label: '', variant_options_text: '{}', is_active: 1, compat: [] };

function stockStatus(p) {
  if (!p.is_active) return { label: 'Hidden', tone: 'grey' };
  if (p.stock_qty === 0) return { label: 'Out of stock', tone: 'red' };
  if (p.stock_qty <= p.reorder_level) return { label: 'Low', tone: 'amber' };
  return { label: 'In stock', tone: 'green' };
}

export default function ProductsPage() {
  const { user } = useAuth();
  const canManageCatalog = user?.role_id === ROLE.MANAGER;
  const [products, setProducts] = useApi('/products');
  const [categories, setCategories] = useApi('/categories');
  const [suppliers] = useApi('/suppliers');
  const [models] = useApi('/motorcycle-models');
  const [compat, setCompat] = useApi('/product-compatibility');
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [onlyLow, setOnlyLow] = useState(false);
  const [editing, setEditing] = useState(null);
  const [showCategories, setShowCategories] = useState(false);
  const [categoryEditing, setCategoryEditing] = useState(null);

  const catName = (id) => categories.find((c) => c.id === id)?.name ?? '-';
  const fits = (pid) => compat.filter((c) => c.product_id === pid).map((c) => models.find((m) => m.id === c.motorcycle_model_id)).filter(Boolean);
  const rows = products.filter((p) =>
    (!cat || p.category_id === Number(cat)) && (!onlyLow || p.stock_qty <= p.reorder_level) && `${p.name} ${p.sku}`.toLowerCase().includes(q.toLowerCase()));

  const stockValue = products.reduce((s, p) => s + p.cost_price * p.stock_qty, 0);
  const retailValue = products.reduce((s, p) => s + p.selling_price * p.stock_qty, 0);

  const open = (p) => setEditing(p ? { ...p, variant_options_text: JSON.stringify(p.variant_options ?? {}, null, 2), compat: compat.filter((c) => c.product_id === p.id).map((c) => c.motorcycle_model_id) } : { ...EMPTY, category_id: categories[0]?.id ?? '', supplier_id: suppliers[0]?.id ?? '' });
  const save = async () => {
    let variant_options;
    try {
      variant_options = JSON.parse(editing.variant_options_text || '{}');
    } catch {
      showError('Product options must be valid JSON. Example: {"Colour":["Black","Red"]}');
      return;
    }
    if (!variant_options || Array.isArray(variant_options) || typeof variant_options !== 'object'
      || Object.values(variant_options).some((values) => !Array.isArray(values) || values.some((value) => typeof value !== 'string'))) {
      showError('Each product option needs a list of text choices. Example: {"Colour":["Black","Red"]}');
      return;
    }
    const ids = editing.compat;
    const productFields = { ...editing };
    delete productFields.compat;
    delete productFields.variant_options_text;
    const product = {
      ...productFields,
      supplier_id: productFields.supplier_id || null,
      promo_price: productFields.promo_price || null, // the database refuses an empty string here
      variant_options,
      variant_group: productFields.variant_group?.trim() || null,
      variant_label: productFields.variant_label?.trim() || null,
    };
    const openingStock = product.id ? 0 : Number(product.stock_qty ?? 0);
    if (!product.id) product.stock_qty = 0;
    const saved = product.id ? await api.put(`/products/${product.id}`, product) : await api.post('/products', product);
    if (openingStock > 0) {
      await api.post('/stock-movements', { product_id: saved.id, movement_type: 'IN', quantity: openingStock, note: 'Opening stock' });
      saved.stock_qty = openingStock;
    }
    const compatibility = await api.put(`/product-compatibility/${saved.id}`, { motorcycle_model_ids: ids });
    setProducts(product.id ? products.map((p) => (p.id === saved.id ? saved : p)) : [...products, saved]);
    setCompat([...compat.filter((c) => c.product_id !== saved.id), ...compatibility]);
    setEditing(null);
    toast(`${saved.name} saved`);
  };
  const del = async (p) => {
    if (!await ask({ title: `Delete ${p.name}?`, message: 'Parts that have been sold or counted cannot be deleted. Edit the part and turn off “Show in shop” instead.', confirm: 'Delete part', danger: true })) return;
    await api.del(`/products/${p.id}`);
    setProducts(products.filter((x) => x.id !== p.id));
    toast(`${p.name} deleted`);
  };
  const toggleModel = (id) => setEditing({ ...editing, compat: editing.compat.includes(id) ? editing.compat.filter((x) => x !== id) : [...editing.compat, id] });
  const set = (k, num) => (e) => setEditing({ ...editing, [k]: num ? Number(e.target.value) : e.target.value });
  const saveCategory = async () => {
    const saved = categoryEditing.id
      ? await api.put(`/categories/${categoryEditing.id}`, categoryEditing)
      : await api.post('/categories', categoryEditing);
    setCategories(categoryEditing.id
      ? categories.map((category) => (category.id === saved.id ? saved : category))
      : [...categories, saved]);
    setCategoryEditing(null);
  };
  const deleteCategory = async (category) => {
    if (!await ask({ title: `Delete category ${category.name}?`, confirm: 'Delete category', danger: true })) return;
    await api.del(`/categories/${category.id}`);
    setCategories(categories.filter((row) => row.id !== category.id));
  };

  return (
    <>
      <PageHeader module="Module 2" title="Products" subtitle={canManageCatalog ? 'Maintain parts, pricing, stock levels and motorcycle fitment' : 'Shop-floor catalogue · view prices, availability and motorcycle fitment'}
        actions={canManageCatalog && <><button className="btn btn-ghost" onClick={() => setShowCategories(true)}>Categories</button><button className="btn" onClick={() => open(null)}>Add part</button></>} />
      <div className="grid grid-4 mb">
        <StatCard label="Active SKUs" value={products.filter((p) => p.is_active).length} />
        {canManageCatalog
          ? <><StatCard label="Stock value (cost)" value={rm(stockValue)} tone="blue" /><StatCard label="Retail value" value={rm(retailValue)} tone="accent" /></>
          : <><StatCard label="In-stock items" value={products.filter((p) => p.stock_qty > 0).length} hint="available to sell" tone="blue" /><StatCard label="Models covered" value={new Set(compat.map((row) => row.motorcycle_model_id)).size} hint="fitment catalogue" tone="accent" /></>}
        <StatCard label="Low / out of stock" value={products.filter((p) => p.stock_qty <= p.reorder_level).length} tone="red" />
      </div>
      <div className="toolbar">
        <input placeholder="Search part or SKU…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={cat} onChange={(e) => setCat(e.target.value)}>
          <option value="">All categories</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <label className="check-filter"><input type="checkbox" style={{ width: 'auto' }} checked={onlyLow} onChange={(e) => setOnlyLow(e.target.checked)} /> Low stock only</label>
      </div>
      <Table
        columns={[
          { key: 'sku', label: 'SKU', render: (r) => <span className="mono">{r.sku}</span> },
          { key: 'name', label: 'Part', render: (r) => <><strong>{r.name}</strong><div className="muted" style={{ fontSize: 12 }}>{catName(r.category_id)}{r.variant_group && ` · ${r.variant_group}`}{r.variant_label && ` · ${r.variant_label}`}</div></> },
          { key: 'fits', label: 'Fits', render: (r) => <span style={{ fontSize: 12.5 }}>{fits(r.id).map((m) => m.model).join(', ') || <span className="muted">—</span>}</span> },
          ...(canManageCatalog ? [{ key: 'cost_price', label: 'Cost', align: 'right', render: (r) => rm(r.cost_price) }] : []),
          { key: 'selling_price', label: 'Price', align: 'right', render: (r) => rm(r.selling_price) },
          { key: 'stock_qty', label: 'Qty / Re-order', align: 'right', render: (r) => <span><strong>{r.stock_qty}</strong> <span className="muted">/ {r.reorder_level}</span></span> },
          { key: 's', label: 'Status', render: (r) => { const s = stockStatus(r); return <Badge tone={s.tone}>{s.label}</Badge>; } },
          ...(canManageCatalog ? [{ key: 'a', label: '', align: 'right', render: (r) => <div className="row-actions"><button className="link-btn" onClick={() => open(r)}>Edit</button><button className="link-btn danger" onClick={() => del(r)}>Delete</button></div> }] : []),
        ]}
        rows={rows} empty="No parts match."
      />

      <Modal open={!!editing} title={editing?.id ? 'Edit part' : 'Add part'} onClose={() => setEditing(null)} onSubmit={save}
        footer={<><button type="button" className="btn btn-ghost" onClick={() => setEditing(null)}>Cancel</button><button className="btn">Save</button></>}>
        {editing && (
          <div className="form-grid">
            <Field label="SKU"><input required maxLength={40} value={editing.sku} onChange={set('sku')} /></Field>
            <Field label="Name"><input required maxLength={150} value={editing.name} onChange={set('name')} /></Field>
            <Field label="Category"><select value={editing.category_id} onChange={set('category_id', true)}>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
            <Field label="Supplier"><select value={editing.supplier_id ?? ''} onChange={(e) => setEditing({ ...editing, supplier_id: e.target.value ? Number(e.target.value) : null })}><option value="">No supplier</option>{suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
            <Field label="Cost price (RM)"><input type="number" required min="0" step="0.01" value={editing.cost_price} onChange={set('cost_price', true)} /></Field>
            <Field label="Selling price (RM)"><input type="number" required min="0.01" step="0.01" value={editing.selling_price} onChange={set('selling_price', true)} /></Field>
            <Field label="Promotion price (optional)"><input type="number" min="0" step="0.01" value={editing.promo_price ?? ''} onChange={(e) => setEditing({ ...editing, promo_price: e.target.value === '' ? null : Number(e.target.value) })} placeholder="Leave blank for regular price" /></Field>
            <div className="full product-campaign-options"><label><input type="checkbox" checked={!!editing.is_active} onChange={(e) => setEditing({ ...editing, is_active: e.target.checked })} /> Show in shop</label><label><input type="checkbox" checked={!!editing.is_featured} onChange={(e) => setEditing({ ...editing, is_featured: e.target.checked })} /> Show in Top Products</label><label><input type="checkbox" checked={!!editing.is_new_arrival} onChange={(e) => setEditing({ ...editing, is_new_arrival: e.target.checked })} /> Show in New Arrivals</label></div>
            <Field label="Stock qty"><input type="number" min="0" step="1" value={editing.stock_qty} disabled={!!editing.id} onChange={set('stock_qty', true)} /></Field>
            {editing.id && <div className="full muted" style={{ fontSize: 12 }}>Record stock changes from Stock Movements so every adjustment is tracked.</div>}
            <Field label="Re-order level"><input type="number" min="0" step="1" value={editing.reorder_level} onChange={set('reorder_level', true)} /></Field>
            <div className="full"><Field label="Product image URL (add photos later)"><input value={editing.image_url ?? ''} onChange={set('image_url')} placeholder="https://…" /></Field></div>
            <Field label="Catalog source (optional)"><input value={editing.catalog_source ?? ''} onChange={set('catalog_source')} placeholder="Supplier or collection" /></Field>
            <Field label="Variation group (shared listing key)"><input value={editing.variant_group ?? ''} onChange={set('variant_group')} placeholder="e.g. sprocket-set-428" /></Field>
            <Field label="Variation label (this SKU)"><input value={editing.variant_label ?? ''} onChange={set('variant_label')} placeholder="e.g. LC135 or 0.8 L" /></Field>
            <div className="full"><Field label="Options (JSON, optional)"><textarea rows={4} value={editing.variant_options_text} onChange={set('variant_options_text')} placeholder={'{"Colour":["Black","Red"],"Size":["S","M","L"]}'} /></Field></div>
            <div className="full"><Field label="Description"><textarea rows={2} value={editing.description ?? ''} onChange={set('description')} /></Field></div>
            <div className="full">
              <Field label="Compatible motorcycle models (used by the parts assistant)">
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {models.map((m) => (
                    <button type="button" key={m.id} onClick={() => toggleModel(m.id)} className={`pay-opt ${editing.compat.includes(m.id) ? 'active' : ''}`} style={{ padding: '6px 10px' }}>
                      {m.brand} {m.model}
                    </button>
                  ))}
                </div>
              </Field>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={showCategories} title="Manage categories" onClose={() => { setShowCategories(false); setCategoryEditing(null); }} onSubmit={saveCategory}
        footer={categoryEditing && <><button type="button" className="btn btn-ghost" onClick={() => setCategoryEditing(null)}>Cancel</button><button className="btn">Save category</button></>}>
        <div style={{ display: 'grid', gap: 10 }}>
          {categories.map((category) => <div key={category.id} className="cart-line">
            <div><strong>{category.name}</strong><div className="muted">{category.description}</div></div>
            <div className="row-actions"><button type="button" className="link-btn" onClick={() => setCategoryEditing({ ...category })}>Edit</button><button type="button" className="link-btn danger" onClick={() => deleteCategory(category)}>Delete</button></div>
          </div>)}
          {categoryEditing ? <>
            <Field label="Name"><input required maxLength={80} value={categoryEditing.name} onChange={(e) => setCategoryEditing({ ...categoryEditing, name: e.target.value })} /></Field>
            <Field label="Description"><input value={categoryEditing.description ?? ''} onChange={(e) => setCategoryEditing({ ...categoryEditing, description: e.target.value })} /></Field>
          </> : <button type="button" className="btn btn-ghost" onClick={() => setCategoryEditing({ name: '', description: '' })}>+ Add category</button>}
        </div>
      </Modal>
    </>
  );
}
