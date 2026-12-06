import { useState } from 'react';
import { PageHeader, Table, Modal, Field, StatCard } from '../../components/ui.jsx';
import { useApi } from '../../hooks/useApi.js';
import { api } from '../../api/client.js';

// MODULE 5 — Recyclable trade-in log (needs a `trade_ins` table in the ERD).
const EMPTY = { product_desc: '', material: 'Steel', weight_kg: 0, customer_id: '' };

export default function TradeInsPage() {
  const [rows, setRows] = useApi('/trade-ins');
  const [users] = useApi('/users');
  const [editing, setEditing] = useState(null);
  const save = async () => {
    const rec = { ...editing, customer_id: editing.customer_id ? Number(editing.customer_id) : null };
    const saved = editing.id ? await api.put(`/trade-ins/${editing.id}`, rec) : await api.post('/trade-ins', rec);
    setRows(editing.id ? rows.map((row) => (row.id === saved.id ? saved : row)) : [...rows, saved]);
    setEditing(null);
  };
  const del = async (row) => {
    if (!confirm(`Delete the ${row.material} trade-in record?`)) return;
    await api.del(`/trade-ins/${row.id}`);
    setRows(rows.filter((item) => item.id !== row.id));
  };
  const byMat = rows.reduce((m, r) => ({ ...m, [r.material]: (m[r.material] ?? 0) + r.weight_kg }), {});

  return (
    <>
      <PageHeader module="Module 5" title="Trade-in Recycling Log" subtitle="Old metal parts collected for recycling" actions={<button className="btn" onClick={() => setEditing({ ...EMPTY })}>+ Log trade-in</button>} />
      <div className="grid grid-4 mb">
        {Object.entries(byMat).map(([k, v]) => <StatCard key={k} label={k} value={`${v.toFixed(1)} kg`} tone="green" />)}
      </div>
      <Table
        columns={[
          { key: 'created_at', label: 'Date' },
          { key: 'product_desc', label: 'Item' },
          { key: 'material', label: 'Material' },
          { key: 'weight_kg', label: 'Weight', align: 'right', render: (r) => `${r.weight_kg} kg` },
          { key: 'customer_id', label: 'From', render: (r) => users.find((u) => u.id === r.customer_id)?.full_name ?? <span className="muted">Walk-in</span> },
          { key: 'a', label: '', align: 'right', render: (r) => <div className="row-actions"><button className="link-btn" onClick={() => setEditing({ ...r })}>Edit</button><button className="link-btn danger" onClick={() => del(r)}>Delete</button></div> },
        ]}
        rows={rows}
      />
      <Modal open={!!editing} title={editing?.id ? 'Edit trade-in' : 'Log trade-in'} onClose={() => setEditing(null)}
        footer={<><button className="btn btn-ghost" onClick={() => setEditing(null)}>Cancel</button><button className="btn" onClick={save}>Save</button></>}>
        {editing && (
          <div className="form-grid">
            <div className="full"><Field label="Item description"><input value={editing.product_desc} onChange={(e) => setEditing({ ...editing, product_desc: e.target.value })} /></Field></div>
            <Field label="Material"><select value={editing.material} onChange={(e) => setEditing({ ...editing, material: e.target.value })}>{['Steel', 'Stainless steel', 'Aluminium', 'Cast iron', 'Rubber'].map((m) => <option key={m}>{m}</option>)}</select></Field>
            <Field label="Weight (kg)"><input type="number" step="0.1" value={editing.weight_kg} onChange={(e) => setEditing({ ...editing, weight_kg: Number(e.target.value) })} /></Field>
            <div className="full"><Field label="Customer (optional)"><select value={editing.customer_id ?? ''} onChange={(e) => setEditing({ ...editing, customer_id: e.target.value })}><option value="">Walk-in</option>{users.filter((u) => u.role_id === 3).map((u) => <option key={u.id} value={u.id}>{u.full_name}</option>)}</select></Field></div>
          </div>
        )}
      </Modal>
    </>
  );
}
