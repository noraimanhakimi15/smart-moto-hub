import { useState } from 'react';
import { PageHeader, Table, Badge, Modal, Field, StatCard } from '../../components/ui.jsx';
import { useApi, when } from '../../hooks/useApi.js';
import { api } from '../../api/client.js';
import { toast } from '../../components/dialog.js';

// MODULE 1 — User & Staff Management (Nor Aiman Hakimi)
// CRUD on `users`, role from `roles`. Report: staff/customer counts + Audit Log page.
const EMPTY = { full_name: '', email: '', phone: '', role_id: 2, is_active: 1, password: '' };

export default function UsersPage() {
  const [users, setUsers] = useApi('/users');
  const [roles] = useApi('/roles');
  const [q, setQ] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [editing, setEditing] = useState(null); // null | {} (new) | user
  const [confirmDel, setConfirmDel] = useState(null);

  const labelRole = (name) => name === 'admin' ? 'manager' : name;
  const roleName = (id) => id === 1 ? 'manager' : roles.find((r) => r.id === id)?.name ?? '-';
  const rows = users.filter((u) => (!roleFilter || u.role_id === Number(roleFilter)) && `${u.full_name} ${u.email}`.toLowerCase().includes(q.toLowerCase()));

  const save = async () => {
    if (editing.id) {
      const u = await api.put(`/users/${editing.id}`, editing);
      setUsers(users.map((x) => (x.id === u.id ? u : x)));
    } else {
      const u = await api.post('/users', { ...editing, created_at: new Date().toISOString().slice(0, 16).replace('T', ' ') });
      setUsers([...users, u]);
    }
    setEditing(null);
    toast('User saved');
  };
  const del = async () => {
    await api.del(`/users/${confirmDel.id}`);
    setUsers(users.filter((x) => x.id !== confirmDel.id));
    setConfirmDel(null);
    toast('User deleted');
  };

  return (
    <>
      <PageHeader module="Module 1" title="Users & Roles" subtitle="Manage manager, staff, boss and customer accounts" actions={<button className="btn" onClick={() => setEditing({ ...EMPTY })}>Add user</button>} />
      <div className="grid grid-4 mb">
        {roles.map((r) => <StatCard key={r.id} label={<span className="cap">{labelRole(r.name)}</span>} value={users.filter((u) => u.role_id === r.id).length} />)}
        <StatCard label="Inactive" value={users.filter((u) => !u.is_active).length} tone="red" />
      </div>
      <div className="toolbar">
        <input placeholder="Search name or email…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
          <option value="">All roles</option>
          {roles.map((r) => <option key={r.id} value={r.id} className="cap">{labelRole(r.name)[0].toUpperCase() + labelRole(r.name).slice(1)}</option>)}
        </select>
      </div>
      <Table
        columns={[
          { key: 'full_name', label: 'Name', render: (r) => <strong>{r.full_name}</strong> },
          { key: 'email', label: 'Email' },
          { key: 'phone', label: 'Phone' },
          { key: 'role_id', label: 'Role', render: (r) => <Badge tone={r.role_id === 1 ? 'accent' : r.role_id === 2 ? 'blue' : 'grey'}><span className="cap">{roleName(r.role_id)}</span></Badge> },
          { key: 'is_active', label: 'Status', render: (r) => <Badge tone={r.is_active ? 'green' : 'red'}>{r.is_active ? 'Active' : 'Inactive'}</Badge> },
          { key: 'updated_at', label: 'Updated', render: (r) => <span className="muted">{when(r.updated_at ?? r.created_at)}</span> },
          { key: 'a', label: '', align: 'right', render: (r) => (
            <div className="row-actions">
              <button className="link-btn" onClick={() => setEditing({ ...r })}>Edit</button>
              <button className="link-btn danger" onClick={() => setConfirmDel(r)}>Delete</button>
            </div>
          ) },
        ]}
        rows={rows}
      />

      <Modal open={!!editing} title={editing?.id ? 'Edit user' : 'Add user'} onClose={() => setEditing(null)} onSubmit={save}
        footer={<><button type="button" className="btn btn-ghost" onClick={() => setEditing(null)}>Cancel</button><button className="btn">Save</button></>}>
        {editing && (
          <div className="form-grid">
            <Field label="Full name"><input required maxLength={100} value={editing.full_name} onChange={(e) => setEditing({ ...editing, full_name: e.target.value })} /></Field>
            <Field label="Phone"><input maxLength={20} value={editing.phone ?? ''} onChange={(e) => setEditing({ ...editing, phone: e.target.value })} /></Field>
            <div className="full"><Field label="Email"><input type="email" required maxLength={120} value={editing.email} onChange={(e) => setEditing({ ...editing, email: e.target.value })} /></Field></div>
            <Field label="Role"><select value={editing.role_id} onChange={(e) => setEditing({ ...editing, role_id: Number(e.target.value) })}>{roles.map((r) => <option key={r.id} value={r.id} className="cap">{labelRole(r.name)[0].toUpperCase() + labelRole(r.name).slice(1)}</option>)}</select></Field>
            <Field label="Status"><select value={Number(editing.is_active)} onChange={(e) => setEditing({ ...editing, is_active: Number(e.target.value) })}><option value={1}>Active</option><option value={0}>Inactive</option></select></Field>
            {!editing.id && <div className="full"><Field label="Temporary password"><input type="password" required minLength={8} maxLength={128} autoComplete="new-password" value={editing.password} onChange={(e) => setEditing({ ...editing, password: e.target.value })} /></Field></div>}
          </div>
        )}
      </Modal>

      <Modal open={!!confirmDel} title="Delete user?" onClose={() => setConfirmDel(null)} onSubmit={del}
        footer={<><button type="button" className="btn btn-ghost" onClick={() => setConfirmDel(null)}>Cancel</button><button className="btn btn-danger">Delete</button></>}>
        <p>Delete <strong>{confirmDel?.full_name}</strong>? Consider setting them to Inactive instead, so their past orders stay linked.</p>
      </Modal>
    </>
  );
}
