import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../../api/client.js';
import { when } from '../../hooks/useApi.js';
import { Card, PageHeader } from '../../components/ui.jsx';

const states = ['Received', 'In progress', 'Resolved'];

function Reply({ report, send, busy }) {
  const [status, setStatus] = useState(report.status);
  return <form className="report-form" onSubmit={e => {
    e.preventDefault();
    send('/reports/' + report.id + '/updates', { status, message: e.currentTarget.elements.message.value }, e.currentTarget);
  }}>
    <label>Report status<select value={status} onChange={e => setStatus(e.target.value)}>
      {states.map(s => <option key={s}>{s}</option>)}
    </select></label>
    <label>Reply to customer<textarea name="message" rows={4} maxLength={2000} required={status === report.status} /></label>
    <button className="btn" disabled={busy}>{busy ? 'Sending…' : 'Send update'}</button>
  </form>;
}

export default function ReportsPage({ boss = false }) {
  const [params, setParams] = useSearchParams();
  const [rows, setRows] = useState([]);
  const [filter, setFilter] = useState(params.get('open') ? 'Unresolved' : '');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    api.get('/reports').then(data => { if (active) setRows(data); })
      .catch(err => { if (active) setError(err.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [refresh]);
  const visible = rows.filter(r => !filter || r.status === filter || (filter === 'Unresolved' && r.status !== 'Resolved'));
  const selected = params.get('id');
  const report = selected ? visible.find(r => String(r.id) === selected) : visible[0];
  async function send(path, body, form) {
    if (busy) return;
    setBusy(true); setNotice(''); setError('');
    try {
      const result = await api.post(path, body);
      form.reset();
      setFilter(''); setParams({ id: result.id });
      setNotice('Report #' + result.id + (boss ? ' updated.' : ' received. Thank you!') +
        (result.email_state === 'Failed' ? ' Email failed. The update is saved in Notifications.' : ' Inbox updated and email sent.'));
      setRefresh(n => n+1);
      window.dispatchEvent(new Event('smh-inbox-read'));
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  return <>
    <PageHeader title={boss ? 'Customer reports' : 'My reports'} subtitle={boss ? 'Review issues and keep customers informed.' : 'Report a problem and follow the shop’s response.'}
      actions={<button className="btn btn-ghost" onClick={() => { setError(''); setRefresh(n => n+1); }}>Refresh</button>} />
    {error && <p role="alert">{error}</p>}{notice && <p role="status" className="report-note">{notice}</p>}
    <div className="report-grid">
      <div>
        {!boss && <Card title="Report a problem">
          <form className="report-form" onSubmit={e => { e.preventDefault(); send('/reports', Object.fromEntries(new FormData(e.currentTarget)), e.currentTarget); }}>
            <label>Subject<input name="subject" required maxLength={120} placeholder="e.g. Missing item in my order" /></label>
            <label>What happened?<textarea name="details" required maxLength={2000} rows={4} placeholder="Include the order or booking number if relevant." /></label>
            <small>Leave out passwords, bank details and verification codes.</small>
            <button className="btn" disabled={busy}>{busy ? 'Sending…' : 'Submit report'}</button>
          </form>
        </Card>}
        <Card title="Report history">
          <select aria-label="Filter reports" value={filter} onChange={e => { setFilter(e.target.value); setParams({}); }}>
            <option value="">All statuses</option><option>Unresolved</option>{states.map(s => <option key={s}>{s}</option>)}
          </select>
          {loading ? <p>Loading…</p> : !visible.length && <p>{filter ? <button className="link-btn" onClick={() => { setFilter(''); setParams({}); }}>No matches. Show all reports</button> : boss ? 'All caught up. New reports will appear here.' : 'Your first report and the shop’s replies will appear here.'}</p>}
          {visible.map(r => <button className="report-row" key={r.id} aria-pressed={report?.id === r.id} disabled={busy} onClick={() => setParams({id:r.id})}>
            <small>#{r.id} · {r.status}</small><strong>{r.subject}</strong>{boss && r.customer_name}
          </button>)}
        </Card>
      </div>
      {report ? <Card title={'#' + report.id + ' · ' + report.subject}>
        <strong>{report.status} · {when(report.created_at)}</strong>
        <p className="report-text">{report.details}</p>
        {report.updates.map((u,i) => <div className="report-note" key={u.id}>
          <strong>{i ? 'X-One' : 'Automatic acknowledgement'} · {u.status}</strong>
          <p className="report-text">{u.message}</p><small>{when(u.created_at)} · Email {u.email_state.toLowerCase()}</small>
        </div>)}
        {boss && <Reply key={report.id + '-' + report.updates.length} report={report} send={send} busy={busy} />}
      </Card> : selected && !loading && <p>Report unavailable.</p>}
    </div>
  </>;
}
