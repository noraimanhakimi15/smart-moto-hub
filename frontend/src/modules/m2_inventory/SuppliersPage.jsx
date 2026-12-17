import { useState } from 'react';
import { PageHeader, Table, Badge, Modal, Field } from '../../components/ui.jsx';
import { useApi } from '../../hooks/useApi.js';
import { api } from '../../api/client.js';
import { ask, toast } from '../../components/dialog.js';

// Suppliers CRUD. In the ERD `suppliers` links to `products`, so it sits under Module 2.
// (Proposal currently lists supplier management under Module 5 — team to confirm owner.)
const EMPTY = { name: '', contact_person: '', phone: '', email: '', address: '', lead_time_days: 3, is_active: 1 };

export default function SuppliersPage() {
  const [suppliers, setSuppliers] = useApi('/suppliers');
  const [products] = useApi('/products');
  const [editing, setEditing] = useState(null);

  const save = async () => {
    const s = editing.id ? await api.put(`/suppliers/${editing.id}`, editing) : await api.post('/suppliers', editing);
    setSuppliers(editing.id ? suppliers.map((x) => (x.id === s.id ? s : x)) : [...suppliers, s]);
    setEditing(null);
    toast(`${s.name} saved`);
  };
  const del = async (supplier) => {
    if (!await ask({ title: `Delete ${supplier.name}?`, message: 'Suppliers that still have parts linked cannot be deleted.', confirm: 'Delete supplier', danger: true })) return;
    await api.del(`/suppliers/${supplier.id}`);
    setSuppliers(suppliers.filter((row) => row.id !== supplier.id));
  };
  const set = (k, num) => (e) => setEditing({ ...editing, [k]: num ? Number(e.target.value) : e.target.value });

  return (
    <>
      <PageHeader module="Module 2" title="Suppliers" subtitle="Who supplies what, and how long they take" actions={<button className="btn" onClick={() => setEditing({ ...EMPTY })}>Add supplier</button>} />
      <Table
        columns={[
          { key: 'name', label: 'Supplier', render: (r) => <strong>{r.name}</strong> },
          { key: 'contact_person', label: 'Contact' },
          { key: 'phone', label: 'Phone' },
          { key: 'email', label: 'Email' },
          { key: 'lead_time_days', label: 'Lead time', align: 'right', render: (r) => `${r.lead_time_days} days` },
          { key: 'n', label: 'Parts', align: 'right', render: (r) => products.filter((p) => p.supplier_id === r.id).length },
          { key: 'is_active', label: 'Status', render: (r) => <Badge tone={r.is_active ? 'green' : 'red'}>{r.is_active ? 'Active' : 'Inactive'}</Badge> },
          { key: 'a', label: '', align: 'right', render: (r) => <div className="row-actions"><button className="link-btn" onClick={() => setEditing({ ...r })}>Edit</button><button className="link-btn danger" onClick={() => del(r)}>Delete</button></div> },
        ]}
        rows={suppliers}
      />
      <Modal open={!!editing} title={editing?.id ? 'Edit supplier' : 'Add supplier'} onClose={() => setEditing(null)} onSubmit={save}
        footer={<><button type="button" className="btn btn-ghost" onClick={() => setEditing(null)}>Cancel</button><button className="btn">Save</button></>}>
        {editing && (
          <div className="form-grid">
            <div className="full"><Field label="Company name"><input required maxLength={120} value={editing.name} onChange={set('name')} /></Field></div>
            <Field label="Contact person"><input value={editing.contact_person ?? ''} onChange={set('contact_person')} /></Field>
            <Field label="Phone"><input maxLength={20} value={editing.phone ?? ''} onChange={set('phone')} /></Field>
            <Field label="Email"><input type="email" value={editing.email ?? ''} onChange={set('email')} /></Field>
            <Field label="Lead time (days)"><input type="number" required min="0" step="1" value={editing.lead_time_days} onChange={set('lead_time_days', true)} /></Field>
            <div className="full"><Field label="Address"><input value={editing.address ?? ''} onChange={set('address')} /></Field></div>
            <Field label="Status"><select value={Number(editing.is_active)} onChange={(e) => setEditing({ ...editing, is_active: e.target.value === '1' })}><option value={1}>Active</option><option value={0}>Inactive</option></select></Field>
          </div>
        )}
      </Modal>
    </>
  );
}
