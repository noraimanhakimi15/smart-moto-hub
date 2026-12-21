import { useState } from 'react';
import { Card, Table } from '../components/ui.jsx';
import { useApi, rm } from '../hooks/useApi.js';
import { api } from '../api/client.js';

const monthName = (month) => new Date(`${month}-01T00:00:00`).toLocaleDateString('en-MY', { month: 'long' });

function change(current, previous, format) {
  const difference = current - previous;
  if (!difference) return 'No change';
  const value = (difference > 0 ? '+' : '−') + format(Math.abs(difference));
  return previous ? `${value} (${(difference / previous * 100).toFixed(1)}%)` : value;
}

export default function MonthlyTarget() {
  const [report, setReport, loading] = useApi('/owner/monthly-target');
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  if (loading || !report.month) return <p role="status">{loading ? 'Loading targets…' : 'Monthly performance unavailable.'}</p>;
  const { current, previous, previous_full: full, target } = report;
  const percentage = target && current.sales / target * 100;
  async function save(event) {
    event.preventDefault();
    setSaving(true);
    try {
      setReport(await api.put('/owner/monthly-target', { month: report.month, amount: draft }));
      setEditing(false); setMessage('Monthly target saved.');
    } catch (e) { setMessage(e.message); }
    finally { setSaving(false); }
  }
  return <div className="target-row mb">
    <section className="target-hero">
      <header><h2>Sales in {monthName(report.month)}</h2>
        {!editing && <button type="button" className="btn btn-ink btn-sm" onClick={() => { setDraft(target ?? ''); setEditing(true); setMessage(''); }}>{target ? 'Edit sales target' : 'Set sales target'}</button>}</header>
      <p className="target-figure">{rm(current.sales)}</p>
      {target ? <>
        <div className="target-track" role="progressbar" aria-label="Monthly sales target achieved" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.min(100, Math.round(percentage))}><span style={{ width: `${Math.min(100, percentage)}%` }} /></div>
        <p>{percentage.toFixed(1)}% of {rm(target)} · {current.sales >= target ? 'target reached' : `${rm(target - current.sales)} to go`}</p>
      </> : !editing && <p>No target set for this month yet.</p>}
      {editing && <div className="target-suggestion">
        <p>Last month: {rm(full.sales)}</p>
        {Number(full.sales) > 0 ? <button type="button" className="btn btn-line btn-sm" onClick={() => setDraft((Number(full.sales)*1.05).toFixed(2))}>
          Use {rm(Number(full.sales)*1.05)} (+5%)
        </button> : <p>Enter your first monthly goal below.</p>}
      </div>}
      {editing && <form className="target-form" onSubmit={save}><label htmlFor="sales-target">Monthly sales target (RM)</label>
        <input id="sales-target" type="number" required autoFocus min=".01" max="999999999999.99" step=".01" value={draft} onChange={e => setDraft(e.target.value)} />
        <button className="btn btn-ink" disabled={saving}>Save target</button>
        <button type="button" className="btn btn-line" disabled={saving} onClick={() => setEditing(false)}>Cancel</button></form>}
      {message && <p role="status">{message}</p>}
    </section>
    <Card title="Compared with last month">
      <Table columns={[
        { key:'metric', label:'Measure' }, { key:'current', label:'This month', align:'right' },
        { key:'previous', label:'Last month, same point', align:'right' }, { key:'change', label:'Change', align:'right' },
        { key:'full', label:`All of ${monthName(report.previous_month)}`, align:'right' },
      ]} rows={[
        {metric:'Sales', current:rm(current.sales), previous:rm(previous.sales), change:change(current.sales, previous.sales, rm), full:rm(full.sales)},
        {metric:'Workshop bookings', current:current.bookings, previous:previous.bookings, change:change(current.bookings, previous.bookings, String), full:full.bookings},
      ]} />
      <small className="muted">Up to {report.through}, Malaysia time. Sales are paid POS and online orders by order date. Bookings are confirmed or completed appointments by workshop time.</small>
    </Card>
  </div>;
}
