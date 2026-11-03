import { useState } from 'react';
import { PageHeader, Table, Badge } from '../../components/ui.jsx';
import { useApi } from '../../hooks/useApi.js';

// MODULE 1 — System Access & Audit Log report (needs an `audit_logs` table in the ERD)
export default function AuditLogPage() {
  const [logs] = useApi('/audit-logs');
  const [users] = useApi('/users');
  const [action, setAction] = useState('');
  const name = (id) => users.find((u) => u.id === id)?.full_name ?? '-';
  const rows = logs.filter((l) => !action || l.action === action);

  return (
    <>
      <PageHeader module="Module 1" title="Audit Log" subtitle="Who did what, and when" actions={<button className="btn btn-ghost" onClick={() => window.print()}>Export / Print</button>} />
      <div className="toolbar">
        <select value={action} onChange={(e) => setAction(e.target.value)}>
          <option value="">All actions</option>
          {['LOGIN', 'CREATE', 'UPDATE', 'DELETE'].map((a) => <option key={a}>{a}</option>)}
        </select>
        <input type="date" />
        <input type="date" />
      </div>
      <Table
        columns={[
          { key: 'created_at', label: 'Time', render: (r) => <span className="mono">{r.created_at}</span> },
          { key: 'user_id', label: 'User', render: (r) => name(r.user_id) },
          { key: 'action', label: 'Action', render: (r) => <Badge tone={{ CREATE: 'green', UPDATE: 'blue', DELETE: 'red' }[r.action] ?? 'grey'}>{r.action}</Badge> },
          { key: 'entity', label: 'Record', render: (r) => <span className="mono">{r.entity}{r.entity_id ? `#${r.entity_id}` : ''}</span> },
          { key: 'detail', label: 'Detail' },
        ]}
        rows={rows}
      />
    </>
  );
}
