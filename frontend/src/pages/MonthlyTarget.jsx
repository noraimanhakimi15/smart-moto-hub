import { useState } from 'react';
import { Card, Table } from '../components/ui.jsx';
import { useApi, rm } from '../hooks/useApi.js';
import { api } from '../api/client.js';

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
  return <Card className="mb" title={`Monthly performance · ${report.month}`} actions={
    !editing && <button className="btn btn-ghost" onClick={() => { setDraft(target ?? ''); setEditing(true); setMessage(''); }}>
      {target ? 'Edit sales target' : 'Set sales target'}</button>}>
    {editing && <form className="toolbar" onSubmit={save}><label>Monthly sales target (RM)
      <input type="number" required autoFocus min=".01" max="999999999999.99" step=".01" value={draft} onChange={e => setDraft(e.target.value)} /></label>
      <button className="btn" disabled={saving}>Save target</button>
      <button type="button" className="btn btn-ghost" disabled={saving} onClick={() => setEditing(false)}>Cancel</button></form>}
    {message && <p role="status">{message}</p>}
    <h3>{rm(current.sales)} {target ? `of ${rm(target)} achieved` : 'in sales this month'}</h3>
    {target && <><progress aria-label="Monthly sales target achieved" max="100" value={Math.min(100, percentage)} style={{width:'100%', accentColor:'var(--accent)'}} />
      <p>{percentage.toFixed(1)}% achieved · {current.sales >= target ? 'Target reached' : rm(target - current.sales) + ' remaining'}</p></>}
    <Table columns={[
      { key:'metric', label:'Measure' }, { key:'current', label:'This month to date' },
      { key:'previous', label:'Last month to same point' }, { key:'change', label:'Change' },
      { key:'full', label:`Full month · ${report.previous_month}` },
    ]} rows={[
      {metric:'Sales', current:rm(current.sales), previous:rm(previous.sales), change:change(current.sales, previous.sales, rm), full:rm(full.sales)},
      {metric:'Workshop bookings', current:current.bookings, previous:previous.bookings, change:change(current.bookings, previous.bookings, String), full:full.bookings},
    ]} />
    <small className="muted">Through {report.through} Malaysia time. Sales include paid POS and online order totals by order date. Bookings count confirmed or completed appointments by workshop time.</small>
  </Card>;
}
