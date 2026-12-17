import { useState } from 'react';
import { PageHeader, Table, Badge } from '../../components/ui.jsx';
import { useApi, when, shopDay } from '../../hooks/useApi.js';

// MODULE 1 — System Access & Audit Log report (needs an `audit_logs` table in the ERD)
export default function AuditLogPage() {
  const [logs] = useApi('/audit-logs');
  const [users] = useApi('/users');
  const [action, setAction] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const name = (id) => users.find((u) => u.id === id)?.full_name ?? '-';
  const rows = logs.filter((l) => (!action || l.action === action) && (!from || shopDay(l.created_at) >= from) && (!to || shopDay(l.created_at) <= to));

  return (
    <>
      <PageHeader module="Module 1" title="Audit Log" subtitle="Who did what, and when" actions={<button className="btn btn-ghost" onClick={() => window.print()}>Export / Print</button>} />
      <div className="toolbar report-filters">
        <label>Action<select value={action} onChange={(e) => setAction(e.target.value)}>
          <option value="">All actions</option>
          {['LOGIN', 'CREATE', 'UPDATE', 'DELETE', 'VOID'].map((a) => <option key={a}>{a}</option>)}
        </select></label>
        <label>From<input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} /></label>
        <label>To<input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} /></label>
      </div>
      <Table
        columns={[
          { key: 'created_at', label: 'Time', render: (r) => <span className="nowrap">{when(r.created_at)}</span> },
          { key: 'user_id', label: 'User', render: (r) => name(r.user_id) },
          { key: 'action', label: 'Action', render: (r) => <Badge tone={{ CREATE: 'green', UPDATE: 'blue', DELETE: 'red', VOID: 'red' }[r.action] ?? 'grey'}>{r.action}</Badge> },
          { key: 'entity', label: 'Record', render: (r) => <span className="mono">{r.entity}{r.entity_id ? `#${r.entity_id}` : ''}</span> },
          { key: 'detail', label: 'Detail' },
        ]}
        rows={rows}
      />
    </>
  );
}
