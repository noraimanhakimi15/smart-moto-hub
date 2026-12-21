import { useEffect, useState } from 'react';
import { PageHeader, StatCard, Card, BarList, Table, DayBars } from '../../components/ui.jsx';
import { rm, today, shopDay, dayLabel } from '../../hooks/useApi.js';
import { api } from '../../api/client.js';
import { ROLE, useAuth } from '../../context/auth.js';
import StaffPerformance from './StaffPerformance.jsx';

const INCLUDED = new Set(['PAID', 'PROCESSING', 'READY_FOR_PICKUP', 'SHIPPED', 'DELIVERED', 'COMPLETED']);

function dates(period, day = today()) {
  if (period === 'monthly') {
    const month = day.slice(0, 7);
    const end = new Date(month + '-01T00:00:00Z');
    end.setUTCMonth(end.getUTCMonth() + 1, 0);
    return { period, date_from: month + '-01', date_to: end.toISOString().slice(0, 10) };
  }
  return { period, date_from: day, date_to: day };
}
const defaults = () => ({ ...dates('monthly'), channel: '', status: '', staff_id: '' });

export default function SalesReportPage() {
  const { user } = useAuth();
  const isStaff = user?.role_id === ROLE.STAFF;
  const [filters, updateFilters] = useState(defaults());
  const [data, setData] = useState({ orders: [], items: [], products: [], staff: [] });
  const [error, setError] = useState('');
  const [tab, setTab] = useState('sales');
  const [loading, setLoading] = useState(true);
  const setFilters = next => {
    setLoading(true);
    updateFilters(next);
  };
  useEffect(() => {
    if (tab === 'staff') return;
    let active = true;
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => { if (value && !['period'].includes(key)) params.set(key, value); });
    api.get(`/sales-report/data?${params.toString()}`).then((result) => { if (active) { setData(result); setError(''); } })
      .catch((e) => { if (active) { setData(old => ({ ...old, orders: [], items: [] })); setError(e.message); } }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [filters, tab]);

  const valid = data.orders.filter((o) => INCLUDED.has(o.status))
    .map(order => ({ ...order, total_amount: order.net_sales ?? order.total_amount }));
  const validIds = new Set(valid.map((o) => o.id));
  const lines = data.items.filter((i) => validIds.has(i.order_id));
  const revenue = valid.reduce((s, order) => s + Number(order.total_amount), 0);
  const cost = lines.reduce((s, i) => s + Number(i.unit_cost) * i.quantity, 0);
  const profit = revenue - cost;
  const dailyBars = filters.period !== 'custom' || (filters.date_from && filters.date_to && filters.date_from.slice(0,7) === filters.date_to.slice(0,7));
  const keyOf = (d) => (dailyBars ? shopDay(d) : shopDay(d).slice(0, 7));
  const grouped = valid.reduce((map, order) => { const key = keyOf(order.created_at); map[key] = (map[key] ?? 0) + Number(order.total_amount); return map; }, {});
  const byPeriod = Object.entries(grouped).sort(([a], [b]) => a.localeCompare(b)).map(([key, value]) => ({ label: dailyBars ? `${dayLabel(key)} ${key.slice(0, 4)}` : key, value }));
  const byChannel = ['POS', 'ONLINE'].map((channel) => ({ label: channel, value: valid.filter((o) => o.order_type === channel).reduce((s, o) => s + Number(o.total_amount), 0) }));
  const byPay = Object.entries(valid.reduce((map, order) => { const method = order.payment_method || 'Unknown'; map[method] = (map[method] ?? 0) + Number(order.total_amount); return map; }, {})).map(([label, value]) => ({ label, value }));
  const productMap = new Map(data.products.map((p) => [p.id, p.name]));
  const top = [...new Set(lines.map((item) => item.product_id))].map((id) => {
    const soldLines = lines.filter((item) => item.product_id === id);
    return { id, name: productMap.get(id) ?? `Product ${id}`, sold: soldLines.reduce((s, i) => s + i.quantity, 0), rev: soldLines.reduce((s, i) => s + i.quantity * Number(i.unit_price), 0) };
  }).sort((a, b) => b.rev - a.rev);
  // Counter (POS) sales belong to the staff member who rang them up. Online sales are never split between staff.
  const staffName = new Map(data.staff.map(s => [s.id, s.full_name]));
  const counter = Object.values(valid.filter(o => o.order_type === 'POS').reduce((map, o) => {
    const row = map[o.staff_id] ??= { id: o.staff_id ?? 0, name: staffName.get(o.staff_id) ?? 'Former staff', orders: 0, revenue: 0 };
    row.orders += 1; row.revenue += Number(o.total_amount); return map;
  }, {})).sort((a, b) => b.revenue - a.revenue);
  const online = byChannel[1].value;

  return <>
    <PageHeader title={isStaff ? 'My performance' : 'Sales & staff performance'} subtitle={tab === 'sales' ? (isStaff ? 'Your own counter sales' : 'Revenue after refunds, profit and best sellers') : (isStaff ? 'Your counter sales, online orders, pickups, services and trade-ins' : 'What each person did: counter sales, online orders, pickups, services and trade-ins')} actions={<button className="btn btn-ghost" onClick={() => window.print()}>Export / Print</button>} />
    <div className="tabs">
      <button aria-pressed={tab === 'sales'} onClick={() => { setTab('sales'); setFilters({...filters, staff_id:''}); }}>Sales performance</button>
      <button aria-pressed={tab === 'staff'} onClick={() => { setTab('staff'); setFilters({...filters, staff_id:'', status:'', channel:''}); }}>Staff performance</button>
    </div>

    <div className="toolbar report-filters">
      <label>Period<select value={filters.period} onChange={e => setFilters({ ...filters, ...dates(e.target.value) })}>
        <option value="daily">Daily</option><option value="monthly">Monthly</option><option value="custom">Custom range</option>
      </select></label>
      {filters.period === 'monthly' ? <label>Month<input type="month" value={filters.date_from.slice(0,7)}
        onChange={e => { if (e.target.value && e.target.validity.valid) setFilters({...filters, ...dates('monthly', e.target.value)}); }} /></label>
        : filters.period === 'daily' ? <label>Date<input type="date" value={filters.date_from}
          onChange={e => setFilters({...filters, ...dates('daily', e.target.value || today())})} /></label> : <>
          <label>From<input type="date" value={filters.date_from} onChange={e => setFilters({...filters, date_from:e.target.value})} /></label>
          <label>To<input type="date" value={filters.date_to} onChange={e => setFilters({...filters, date_to:e.target.value})} /></label>
        </>}
      <button className="btn btn-ghost" onClick={() => setFilters(defaults())}>Reset</button>
    </div>
    {tab === 'staff' ? <StaffPerformance isStaff={isStaff} filters={filters} update={setFilters} /> : <>
    <div className="toolbar report-filters">
      {!isStaff && <label>Channel<select value={filters.channel} onChange={(e) => setFilters({ ...filters, channel: e.target.value, staff_id: e.target.value === 'POS' ? filters.staff_id : '' })}><option value="">All channels</option><option value="POS">POS</option><option value="ONLINE">Online</option></select></label>}
      <label>Status<select value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}><option value="">All paid statuses</option>{Array.from(INCLUDED).map((s) => <option key={s} value={s}>{s.replaceAll('_', ' ')}</option>)}</select></label>
      {!isStaff && filters.channel === 'POS' && <label>Cashier<select value={filters.staff_id} onChange={e => setFilters({ ...filters, staff_id: e.target.value })}><option value="">All cashiers</option>{data.staff.map(s => <option key={s.id} value={s.id}>{s.full_name}</option>)}</select></label>}
    </div>
    {error && <p className="account-error" role="alert">{error}</p>}{loading && <p className="muted">Updating report…</p>}
    {!loading && !error && <>
    <div className="grid grid-4 mb"><StatCard label="Net sales" value={rm(revenue)} tone="accent" /><StatCard label="Cost of goods" value={rm(cost)} /><StatCard label="Gross profit" value={rm(profit)} tone="green" /><StatCard label="Margin" value={`${revenue ? ((profit / revenue) * 100).toFixed(1) : 0}%`} hint={`${valid.length} paid / active orders`} tone="blue" /></div>
    <div className="grid grid-2 mb"><Card title={dailyBars ? 'Revenue by day' : 'Revenue by month'}>{byPeriod.length ? <DayBars data={byPeriod} format={rm} summary={<><strong>{rm(revenue)}</strong> across {byPeriod.length} {dailyBars ? 'trading day' : 'month'}{byPeriod.length === 1 ? '' : 's'}</>} /> : <p className="muted">No paid sales here. Choose another period or reset the filters.</p>}</Card><div className="grid">{!isStaff && <Card title="By channel"><BarList data={byChannel} format={rm} tone="blue" /></Card>}<Card title="By payment method"><BarList data={byPay} format={rm} tone="green" /></Card></div></div>
    {!isStaff && <div className="grid grid-2 mb">
      <Card title="Counter sales by staff member"><Table columns={[{ key: 'name', label: 'Staff' }, { key: 'orders', label: 'Sales', align: 'right' }, { key: 'revenue', label: 'Revenue', align: 'right', render: r => rm(r.revenue) }]} rows={counter} empty="No counter sales match these filters." /></Card>
      <Card title="Online sales"><p className="stat-big">{rm(online)}</p><p className="muted">{valid.filter(o => o.order_type === 'ONLINE').length} online orders. Online revenue is not credited to any staff member. The staff who packed, shipped or handed them over are shown under Staff performance.</p></Card>
    </div>}
    <Card title="Top-selling parts before discounts and returns"><Table columns={[{ key: 'name', label: 'Part' }, { key: 'sold', label: 'Units sold', align: 'right' }, { key: 'rev', label: 'Revenue', align: 'right', render: (r) => rm(r.rev) }]} rows={top.slice(0, 15)} empty="No sales match these filters." /></Card>
    </>}
    </>}
  </>;
}
