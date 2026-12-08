import { Link } from 'react-router-dom';
import { BarList } from '../components/ui.jsx';
import { PageHeader, StatCard, Card, Table, Badge } from '../components/ui.jsx';
import { useApi, rm } from '../hooks/useApi.js';
import { useAuth, ROLE } from '../context/auth.js';

// Each business role lands on the work they own: management, shop-floor operations, or oversight.
export default function DashboardPage() {
  const { user } = useAuth();
  const role = user?.role_id;
  const isBoss = role === ROLE.BOSS;
  const isStaff = role === ROLE.STAFF;
  const [products] = useApi('/products');
  const [summary] = useApi('/dashboard/summary');
  const [orders] = useApi('/orders');
  const [bookings] = useApi('/bookings');
  const [analytics] = useApi('/analytics/summary', !isStaff);

  const lowStock = products.filter((p) => p.is_active && p.stock_qty <= p.reorder_level);
  const operationalOrders = orders.filter((row) => row.order_type === 'ONLINE' && ['PAID', 'PROCESSING', 'READY_FOR_PICKUP', 'SHIPPED'].includes(row.status));
  const pendingBookings = bookings.filter((row) => row.status === 'PENDING');
  const myBookings = bookings.filter((row) => row.status === 'CONFIRMED' && row.staff_id === user?.id);
  const recentOrders = [...(summary.recent_orders ?? [])].reverse().slice(0, 5);

  if (isBoss) {
    const trend = (analytics.revenue_by_month ?? []).slice(-6).map((row) => ({ label: row.month, value: Number(row.revenue) }));
    return <>
      <PageHeader title="Executive dashboard" subtitle="Business performance, financial health and sustainability · read only" actions={<Link to="/admin/sales-report" className="btn">Open sales report</Link>} />
      <div className="grid grid-4 mb">
        <StatCard label="Recorded revenue" value={rm(analytics.revenue ?? 0)} hint="recognized orders" tone="accent" />
        <StatCard label="Gross margin" value={rm(analytics.gross_margin ?? 0)} hint={`Cost of goods ${rm(analytics.cost_of_goods ?? 0)}`} tone="blue" />
        <StatCard label="CO₂e avoided" value={`${Number(analytics.delivery_co2e_saved_kg ?? 0).toFixed(1)} kg`} hint={`${analytics.trips_saved ?? 0} supplier trips saved`} tone="green" />
        <StatCard label="Low stock lines" value={analytics.low_stock_count ?? 0} hint="management attention required" tone="red" />
      </div>
      <div className="grid grid-2-1">
        <Card title="Revenue trend" actions={<Link to="/admin/sales-report" className="link-btn">Full report</Link>}>
          {trend.length ? <BarList data={trend} format={rm} /> : <p className="muted">Revenue will appear here after sales are recorded.</p>}
          {analytics.insight_text && <p className="muted" style={{ marginBottom: 0 }}>{analytics.insight_text}</p>}
        </Card>
        <Card title="Sustainability snapshot" actions={<Link to="/admin/green" className="link-btn">Green analytics</Link>}>
          <div className="role-dashboard-highlight"><strong>{analytics.approved_batches ?? 0}</strong><span>approved supplier batches</span></div>
          <div className="role-dashboard-highlight"><strong>{Number(analytics.recycled_metal_kg ?? 0).toFixed(1)} kg</strong><span>metal recorded from trade-ins</span></div>
          <p className="muted">Audit history is available in the management record.</p>
          <Link to="/admin/audit-log" className="btn btn-ghost">Review audit log</Link>
        </Card>
      </div>
    </>;
  }

  if (isStaff) {
    const workOrders = operationalOrders.filter((row) => row.status !== 'SHIPPED');
    return <>
      <PageHeader title="Shop floor" subtitle={`Welcome, ${user?.full_name}. Your shift focuses on customers, orders and workshop service.`} actions={<Link to="/admin/pos" className="btn">+ New POS sale</Link>} />
      <div className="grid grid-4 mb">
        <StatCard label="Orders to pack" value={operationalOrders.filter((row) => ['PAID', 'PROCESSING'].includes(row.status)).length} hint="paid online orders" tone="accent" />
        <StatCard label="Pickups to hand over" value={operationalOrders.filter((row) => row.status === 'READY_FOR_PICKUP').length} hint="packed and awaiting collection" tone="blue" />
        <StatCard label="Booking requests" value={pendingBookings.length} hint="waiting for a staff member" tone="red" />
        <StatCard label="My appointments" value={myBookings.length} hint="confirmed and assigned to you" tone="green" />
      </div>
      <div className="grid grid-2-1">
        <Card title="Fulfilment queue" actions={<Link to="/admin/orders" className="link-btn">Manage orders</Link>}>
          <Table empty="No online orders need shop-floor attention." columns={[
            { key: 'order', label: 'Order', render: (row) => <span className="mono">ORD-{row.id}</span> },
            { key: 'created_at', label: 'Received', render: (row) => <span className="muted">{String(row.created_at ?? '').slice(0, 16)}</span> },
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
          ]} rows={pendingBookings.slice(0, 5)} /> : <p className="muted">No new requests. Your confirmed appointments stay in the service timetable.</p>}
        </Card>
      </div>
      <p className="muted role-dashboard-note">For product prices, descriptions and compatibility, use the catalogue as a reference. Product setup and supplier decisions belong to the Manager.</p>
    </>;
  }

  // Manager: maintain the catalog, people, suppliers and controls while monitoring daily exceptions.
  return <>
    <PageHeader title="Manager dashboard" subtitle="Manage the team, product catalog, purchasing and shop operations." actions={<Link to="/admin/products" className="btn">+ Add or update product</Link>} />
    <div className="grid grid-4 mb">
      <StatCard label="Catalog items" value={products.length} hint="active parts and variations" tone="accent" />
      <StatCard label="Re-order alerts" value={lowStock.length} hint="review purchasing needs" tone="red" />
      <StatCard label="Booking requests" value={pendingBookings.length} hint="shop team response needed" tone="blue" />
      <StatCard label="Online orders in progress" value={operationalOrders.length} hint="monitor fulfilment workload" tone="green" />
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
        <p className="muted">Keep catalog data, access and purchasing rules accurate for the shop team.</p>
      </Card>
    </div>
    <Card title="Latest orders" className="mt">
      <Table empty="No orders recorded yet." columns={[
        { key: 'id', label: 'Order', render: (row) => <span className="mono">ORD-{row.id}</span> },
        { key: 'order_type', label: 'Channel', render: (row) => <Badge tone={row.order_type === 'POS' ? 'grey' : 'blue'}>{row.order_type}</Badge> },
        { key: 'status', label: 'Status', render: (row) => <StatusBadge s={row.status} /> },
        { key: 'total_amount', label: 'Total', align: 'right', render: (row) => rm(row.total_amount) },
      ]} rows={recentOrders} />
    </Card>
  </>;
}

export function StatusBadge({ s }) {
  const tone = { PENDING: 'amber', PAID: 'blue', PROCESSING: 'blue', READY_FOR_PICKUP: 'accent', SHIPPED: 'accent', DELIVERED: 'green', COMPLETED: 'green', CANCELLED: 'red' }[s] ?? 'grey';
  return <Badge tone={tone}>{s?.replaceAll('_', ' ')}</Badge>;
}
