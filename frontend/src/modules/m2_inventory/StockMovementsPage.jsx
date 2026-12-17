import { useState } from 'react';
import { PageHeader, Table, Badge, Modal, Field } from '../../components/ui.jsx';
import { useApi, when } from '../../hooks/useApi.js';
import { api } from '../../api/client.js';
import { toast } from '../../components/dialog.js';
import { useAuth } from '../../context/auth.js';

// MODULE 2 — stock in / out / adjust (`stock_movements`). Each entry should also update products.stock_qty in Flask.
export default function StockMovementsPage() {
  const { user } = useAuth();
  const [moves, setMoves] = useApi('/stock-movements');
  const [products, setProducts] = useApi('/products');
  const [users] = useApi('/users');
  const [form, setForm] = useState(null);

  const pName = (id) => products.find((p) => p.id === id)?.name ?? '-';
  const uName = (id) => users.find((u) => u.id === id)?.full_name ?? '-';
  const quantityLabel = (movement) => {
    if (movement.movement_type === 'ADJUST') {
      const match = movement.note?.match(/Physical count set to (\d+) \(from (\d+)\)/);
      if (match) {
        const delta = Number(match[1]) - Number(match[2]);
        return `${delta > 0 ? '+' : '−'}${Math.abs(delta)}`;
      }
    }
    return `${movement.movement_type === 'IN' ? '+' : movement.movement_type === 'OUT' ? '−' : '±'}${movement.quantity}`;
  };

  const save = async () => {
    const m = await api.post('/stock-movements', { ...form, user_id: user.id, created_at: new Date().toISOString().slice(0, 16).replace('T', ' ') });
    setMoves([...moves, m]);
    api.get('/products').then(setProducts).catch(() => {});
    setForm(null);
    toast('Stock updated');
  };

  return (
    <>
      <PageHeader module="Module 2" title="Stock Movements" subtitle="Every stock-in, stock-out and stock count, newest first"
        actions={<button className="btn" onClick={() => setForm({ product_id: products[0]?.id, movement_type: 'IN', quantity: 1, reference: '', note: '' })}>Record movement</button>} />
      <Table
        columns={[
          { key: 'created_at', label: 'Time', render: (r) => <span className="nowrap">{when(r.created_at)}</span> },
          { key: 'product_id', label: 'Part', render: (r) => pName(r.product_id) },
          { key: 'movement_type', label: 'Type', render: (r) => <Badge tone={{ IN: 'green', OUT: 'blue', ADJUST: 'amber' }[r.movement_type]}>{r.movement_type}</Badge> },
          { key: 'quantity', label: 'Qty', align: 'right', render: (r) => <strong>{quantityLabel(r)}</strong> },
          { key: 'reference', label: 'Reference', render: (r) => <span className="mono">{r.reference}</span> },
          { key: 'note', label: 'Note' },
          { key: 'user_id', label: 'By', render: (r) => uName(r.user_id) },
        ]}
        rows={[...moves].reverse()}
      />
      <Modal open={!!form} title="Record stock movement" onClose={() => setForm(null)} onSubmit={save}
        footer={<><button type="button" className="btn btn-ghost" onClick={() => setForm(null)}>Cancel</button><button className="btn">Save</button></>}>
        {form && (
          <div className="form-grid">
            <div className="full"><Field label="Part"><select value={form.product_id} onChange={(e) => setForm({ ...form, product_id: Number(e.target.value) })}>{products.map((p) => <option key={p.id} value={p.id}>{p.sku} · {p.name} ({p.stock_qty} on hand)</option>)}</select></Field></div>
            <Field label="Type"><select value={form.movement_type} onChange={(e) => setForm({ ...form, movement_type: e.target.value, quantity: e.target.value === 'ADJUST' ? form.quantity : Math.max(1, form.quantity) })}><option>IN</option><option>OUT</option><option>ADJUST</option></select></Field>
            <Field label={form.movement_type === 'ADJUST' ? 'Counted stock (zero is allowed)' : 'Quantity (greater than zero)'}><input type="number" required step="1" min={form.movement_type === 'ADJUST' ? 0 : 1} value={form.quantity} onChange={(e) => setForm({ ...form, quantity: Number(e.target.value) })} /></Field>
            <Field label="Reference"><input placeholder="PO / ORD / STOCKTAKE no." value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} /></Field>
            <Field label="Note"><input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} /></Field>
          </div>
        )}
      </Modal>
    </>
  );
}
