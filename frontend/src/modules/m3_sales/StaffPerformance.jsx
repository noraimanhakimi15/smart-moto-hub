import { useEffect, useState } from 'react';
import { StatCard, Card, Table } from '../../components/ui.jsx';
import { rm } from '../../hooks/useApi.js';
import { api } from '../../api/client.js';

// Work each person did in the period. Online revenue stays with the online
// channel; packing, pickups and shipping are counted as work, not as sales.
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const hours = h => h == null ? '—' : h < 1 ? (h * 60 < 1 ? "under 1 min" : `${Math.round(h * 60)} min`) : h < 48 ? `${h.toFixed(1)} h` : `${(h / 24).toFixed(1)} days`;

export default function StaffPerformance({ isStaff }) {
  const [filters, setFilters] = useState({ date_from: '', date_to: '', staff_id: '' });
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    const params = new URLSearchParams(Object.entries(filters).filter(([, v]) => v));
    api.get(`/sales-report/staff-performance?${params}`)
      .then(result => { if (active) { setData(result); setError(''); } })
      .catch(e => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [filters]);
  const rows = data?.staff ?? [];
  const sum = key => rows.reduce((s, r) => s + r[key], 0);
  const set = (key, value) => setFilters({ ...filters, [key]: value });
  const me = isStaff ? rows[0] : null;
  return <>
    <div className="toolbar report-filters">
      <label>From<input type="date" value={filters.date_from} onChange={e => set('date_from', e.target.value)} /></label>
      <label>To<input type="date" value={filters.date_to} onChange={e => set('date_to', e.target.value)} /></label>
      {!isStaff && <label>Staff<select value={filters.staff_id} onChange={e => set('staff_id', e.target.value)}><option value="">Everyone</option>{(data?.team ?? []).map(s => <option key={s.id} value={s.id}>{s.full_name}</option>)}</select></label>}
      <button className="btn btn-ghost" onClick={() => setFilters({ date_from: '', date_to: '', staff_id: '' })}>Reset</button>
    </div>
    {error && <p className="account-error" role="alert">{error}</p>}
    {!data && !error && <p className="muted">Loading…</p>}
    {data && <>
      <div className="grid grid-4 mb">
        <StatCard label="Counter sales" value={sum('counter_sales')} hint={rm(sum('counter_revenue'))} tone="accent" />
        <StatCard label="Online orders packed" value={sum('packed')} hint={`${plural(sum('pickups'), 'pickup')} handed over · ${sum('shipped')} shipped`} tone="blue" />
        <StatCard label="Workshop services done" value={sum('services')} />
        <StatCard label="Trade-ins inspected" value={sum('trade_ins')} tone="green" />
      </div>
      {me && me.avg_hours != null && <p className="muted mb">On average you got an online order ready {hours(me.avg_hours)} after it was placed.</p>}
      {!isStaff && <Card title="Work by staff member">
        <Table columns={[
          { key: 'full_name', label: 'Staff', render: r => <>{r.full_name}{r.role === 'manager' && <small className="muted"> (manager)</small>}</> },
          { key: 'counter_sales', label: 'Counter sales', align: 'right', render: r => <span className="nowrap">{r.counter_sales} · {rm(r.counter_revenue)}</span> },
          { key: 'packed', label: 'Packed', align: 'right' },
          { key: 'pickups', label: 'Handed over', align: 'right' },
          { key: 'shipped', label: 'Shipped', align: 'right' },
          { key: 'services', label: 'Services', align: 'right' },
          { key: 'trade_ins', label: 'Trade-ins', align: 'right' },
          { key: 'avg_hours', label: 'Avg. ready in', align: 'right', render: r => <span className="nowrap">{hours(r.avg_hours)}</span> },
        ]} rows={rows} empty="No staff match these filters." />
        <p className="muted">Packed = online orders made ready for pickup or shipped. Avg. ready in = time from the order being placed to it being packed.</p>
      </Card>}
      {data.online && <p className="muted">Online sales in this period: <strong>{rm(data.online.revenue)}</strong> from {data.online.orders} orders. This stays in online sales and is not added to anyone’s counter sales, so nothing is counted twice.</p>}
    </>}
  </>;
}
