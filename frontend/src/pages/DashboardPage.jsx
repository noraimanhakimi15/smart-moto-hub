import { useState } from 'react';
import MonthlyTarget from './MonthlyTarget.jsx';
import { Link } from 'react-router-dom';
import { PageHeader, StatCard, Card, Table, Badge, DayBars } from '../components/ui.jsx';
import { useApi, rm, when, salesByDay, today, dayLabel } from '../hooks/useApi.js';
import { useAuth, ROLE } from '../context/auth.js';

// Each business role lands on the work they own: management, shop-floor operations, or oversight.
export default function DashboardPage() {
  const { user } = useAuth();
  const role = user?.role_id;
  const isBoss = role === ROLE.BOSS;
  const isStaff = role === ROLE.STAFF;
  const [products] = useApi('/products', !isBoss);
  const [summary] = useApi('/dashboard/summary', !isBoss);
  const [orders] = useApi('/orders');
  const [bookings] = useApi('/bookings', !isBoss);
  const [brief, , loadingBrief] = useApi('/owner/briefing', isBoss);

  const [openedAt] = useState(Date.now);
  const [reports, , loadingReports] = useApi('/reports', isBoss);
  const lowStock = products.filter((p) => p.is_active && p.stock_qty <= p.reorder_level);
  const operationalOrders = orders.filter((row) => row.order_type === 'ONLINE' && ['PAID', 'PROCESSING', 'READY_FOR_PICKUP', 'SHIPPED'].includes(row.status));
  const pendingBookings = bookings.filter((row) => row.status === 'PENDING');
  const myBookings = bookings.filter((row) => row.status === 'CONFIRMED' && row.staff_id === user?.id);
  const fortnight = salesByDay(orders, 14);
  const fortnightTotal = fortnight.reduce((sum, day) => sum + day.value, 0);
  const nextJobs = myBookings.filter((row) => String(row.scheduled_at).slice(0, 10) >= today())
    .sort((a, b) => String(a.scheduled_at).localeCompare(String(b.scheduled_at))).slice(0, 5);
  const recentOrders = [...(summary.recent_orders ?? [])].reverse().slice(0, 5);

  if (isBoss) {
    const unresolved = reports.filter(r => r.status !== 'Resolved');
    const overdue = unresolved.filter(r => openedAt - Date.parse(r.created_at.replace(' ', 'T') + 'Z') >= 48*3600000);
    if (loadingBrief) return <p>Loading the owner briefing…</p>;
    if (!brief.day) return <p role="alert">The owner briefing is unavailable.</p>;
    return <>
      <PageHeader title="Owner briefing" subtitle={`How the shop is doing today, ${dayLabel(brief.day)}`}
        actions={<Link to="/admin/sales-report" className="btn btn-ghost">Sales analysis</Link>} />
      <Link className="action-strip" to="/admin/reports?open=1">
        <strong>{loadingReports ? 'Checking reports…' : unresolved.length + ' unresolved customer reports'}</strong>
        <span>{overdue.length ? overdue.length + ' open for 48+ hours · ' : ''}Review reports →</span>
      </Link>
      <MonthlyTarget />
      <Card title="Daily sales" className="mb"><DayBars data={fortnight} format={rm} summary={<><strong>{rm(fortnightTotal)}</strong> in the last 14 days</>} /></Card>
      <div className="grid grid-3 mb">
        <StatCard label="Appointments today" value={brief.appointments} hint={`${brief.booked_minutes} workshop minutes booked`} tone="blue" />
        <StatCard label="Paid orders to prepare" value={brief.packing} hint={`${brief.uncollected} other orders ready for pickup`} tone="accent" />
        <StatCard label="Parts at reorder level" value={brief.low_count} hint="Active stock lines" tone="red" />
      </div>
      <div className="grid grid-2-1">
        <Card title="Stock to discuss with the manager">
          <Table rows={brief.stock_watch} empty="All active parts are above their reorder levels." columns={[
            { key: 'name', label: 'Part' }, { key: 'quantity', label: 'On hand' }, { key: 'reorder', label: 'Reorder level' },
          ]} />
        </Card>
        <Card title="Customer follow-up">
          <div className="role-dashboard-highlight"><strong>{brief.waiting_bookings}</strong><span>booking requests waiting for an answer</span></div>
          <div className="role-dashboard-highlight"><strong>{brief.open_returns}</strong><span>returns and refunds still open</span></div>
          <Link className="btn btn-ghost mt" to="/admin/green">Open sustainability report</Link>
        </Card>
      </div>
    </>;
  }

  if (isStaff) {
    const workOrders = operationalOrders.filter(row => row.status !== 'SHIPPED')
      .sort((a,b) => a.created_at.localeCompare(b.created_at));
    const tasks = [
      ...nextJobs.filter(j => j.scheduled_at.startsWith(today())).map(j => [j.scheduled_at.slice(11,16) + ' · Service BK-' + j.id,'bookings']),
      pendingBookings.length && ['Review ' + pendingBookings.length + ' booking requests','bookings'],
      ...workOrders.map(o => [o.status === 'READY_FOR_PICKUP' ? 'Hand over ORD-' + o.id + ' on arrival' : 'Pack ORD-' + o.id,'orders?order=' + o.id])
    ].filter(Boolean);
    return <>
      <PageHeader title="Shop floor" subtitle={`Welcome, ${user?.full_name}. Here is what needs doing.`} actions={<Link to="/admin/pos" className="btn">New POS sale</Link>} />
      <Card title="Up next" className="mb">
        {tasks.length ? <ol className="work-next">{tasks.slice(0,4).map(([label,path]) => <li key={label}><Link to={'/admin/'+path}>{label} →</Link></li>)}</ol>
          : <Link to="/admin/bookings">Queue clear. Check the next appointments →</Link>}
      </Card>
      <div className="grid grid-4 mb">
        <StatCard to="/admin/orders" label="Orders to pack" value={operationalOrders.filter((row) => ['PAID', 'PROCESSING'].includes(row.status)).length} hint="paid online orders" tone="accent" />
        <StatCard to="/admin/orders" label="Pickups to hand over" value={operationalOrders.filter((row) => row.status === 'READY_FOR_PICKUP').length} hint="packed and awaiting collection" tone="blue" />
        <StatCard to="/admin/bookings" label="Booking requests" value={pendingBookings.length} hint="waiting for a staff member" tone="red" />
        <StatCard to="/admin/bookings" label="My appointments" value={myBookings.length} hint="confirmed and assigned to you" tone="green" />
      </div>
      <div className="grid grid-2-1">
        <Card title="Fulfilment queue" actions={<Link to="/admin/orders" className="link-btn">Manage orders</Link>}>
          <Table empty="No online orders need shop-floor attention." columns={[
            { key: 'order', label: 'Order', render: (row) => <span className="mono">ORD-{row.id}</span> },
            { key: 'created_at', label: 'Received', render: (row) => <span className="muted">{when(row.created_at)}</span> },
            { key: 'delivery_method', label: 'Fulfilment', render: (row) => row.delivery_method === 'PICKUP' ? 'Shop pickup' : 'Courier' },
            { key: 'status', label: 'Next step', render: (row) => <StatusBadge s={row.status} /> },
            { key: 'total_amount', label: 'Total', align: 'right', render: (row) => rm(row.total_amount) },
          ]} rows={workOrders.slice(0, 8)} />
        </Card>
        <Card title="Workshop requests" actions={<Link to="/admin/bookings" className="link-btn">Open timetable</Link>}>
          {pendingBookings.length ? <Table empty="No booking requests." columns={[
            { key: 'id', label: 'Booking', render: (row) => `BK-${row.id}` },
            { key: 'customer_name', label: 'Customer' },
            { key: 'service_type', label: 'Service' },
          ]} rows={pendingBookings.slice(0, 5)} /> : <p className="muted">No new requests.</p>}
        </Card>
      </div>
      <Card title="My next appointments" className="mt">
        <Table empty="Nothing booked. Accept a request above to add it to your timetable." columns={[
          { key: 'scheduled_at', label: 'When', render: (row) => <strong>{slot(row.scheduled_at)}</strong> },
          { key: 'customer_name', label: 'Customer' },
          { key: 'bike_model', label: 'Motorcycle' },
          { key: 'service_type', label: 'Service' },
          { key: 'duration_minutes', label: 'Length', align: 'right', render: (row) => `${row.duration_minutes} min` },
        ]} rows={nextJobs} />
      </Card>
    </>;
  }

  // Manager: maintain the catalog, people, suppliers and controls while monitoring daily exceptions.
  return <>
    <PageHeader title="Manager dashboard" subtitle="Sales, stock and everything waiting for the shop." actions={<Link to="/admin/products" className="btn">Manage products</Link>} />
    <section className="sales-hero mb">
      <div><h2>Sales this month</h2><p className="sales-figure">{rm(summary.month_revenue ?? 0)}</p><p>{summary.month_order_count ?? 0} paid orders, shop and online</p><Link to="/admin/sales-report" className="btn">Open sales report</Link></div>
      <DayBars data={fortnight} format={rm} summary={<><strong>{rm(fortnightTotal)}</strong> in the last 14 days</>} />
    </section>
    <div className="grid grid-4 mb">
      <StatCard to="/admin/products" label="Catalog items" value={products.filter((p) => p.is_active).length} hint="active parts and variations" tone="accent" />
      <StatCard to="/admin/batching" label="Re-order alerts" value={lowStock.length} hint="review purchasing needs" tone="red" />
      <StatCard to="/admin/bookings" label="Booking requests" value={pendingBookings.length} hint="shop team response needed" tone="blue" />
      <StatCard to="/admin/orders" label="Online orders in progress" value={operationalOrders.length} hint="monitor fulfilment workload" tone="green" />
    </div>
    <div className="grid grid-2-1">
      <Card title="Re-order review" actions={<Link to="/admin/products" className="link-btn">Manage catalog</Link>}>
        <Table empty="No products are below their re-order level." columns={[
          { key: 'sku', label: 'SKU', render: (row) => <span className="mono">{row.sku}</span> },
          { key: 'name', label: 'Product' },
          { key: 'stock_qty', label: 'On hand', align: 'right', render: (row) => <Badge tone={row.stock_qty === 0 ? 'red' : 'amber'}>{row.stock_qty}</Badge> },
          { key: 'reorder_level', label: 'Re-order at', align: 'right' },
        ]} rows={lowStock.slice(0, 8)} />
      </Card>
      <Card title="Management shortcuts">
        <div className="role-dashboard-links">
          <Link to="/admin/users">Team accounts & roles</Link>
          <Link to="/admin/suppliers">Suppliers & purchasing</Link>
          <Link to="/admin/batching">Supplier batch suggestions</Link>
          <Link to="/admin/consultation">Parts assistant knowledge</Link>
          <Link to="/admin/audit-log">Audit history</Link>
        </div>
      </Card>
    </div>
    <Card title="Latest orders" className="mt">
      <Table empty="No orders recorded yet." columns={[
        { key: 'id', label: 'Order', render: (row) => <span className="mono">ORD-{row.id}</span> },
        { key: 'created_at', label: 'Placed', render: (row) => <span className="muted">{when(row.created_at)}</span> },
        { key: 'order_type', label: 'Channel', render: (row) => <Badge tone={row.order_type === 'POS' ? 'grey' : 'blue'}>{row.order_type}</Badge> },
        { key: 'status', label: 'Status', render: (row) => <StatusBadge s={row.status} /> },
        { key: 'total_amount', label: 'Total', align: 'right', render: (row) => rm(row.total_amount) },
      ]} rows={recentOrders} />
    </Card>
  </>;
}

// Booking slots are already stored in shop time, so they are not shifted like created_at.
const slot = (value) => `${dayLabel(String(value).slice(0, 10))}, ${String(value).slice(11, 16)}`;

export function StatusBadge({ s }) {
  const tone = { PENDING: 'amber', PAID: 'blue', PROCESSING: 'blue', READY_FOR_PICKUP: 'accent', SHIPPED: 'accent', DELIVERED: 'green', COMPLETED: 'green', CANCELLED: 'red' }[s] ?? 'grey';
  return <Badge tone={tone}>{s?.replaceAll('_', ' ')}</Badge>;
}
