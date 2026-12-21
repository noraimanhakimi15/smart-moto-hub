import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { PageHeader, Table, Badge, Modal, Field, Card, StatCard, BarList } from '../../components/ui.jsx';
import { StatusBadge } from '../../pages/DashboardPage.jsx';
import { useApi, rm, when, shopDay } from '../../hooks/useApi.js';
import { api } from '../../api/client.js';
import { ask, toast } from '../../components/dialog.js';
import { useAuth, ROLE } from '../../context/auth.js';

// MODULE 3 — Orders list (POS + online). Update status / void (CANCELLED) here.
export default function OrdersPage({ posReview = false }) {
  const { user } = useAuth();
  const [orders, setOrders] = useApi('/orders');
  const [items] = useApi('/order-items');
  const [products] = useApi('/products');
  const [users] = useApi('/users');
  const [invoices] = useApi('/e-invoices');
  const [params, setParams] = useSearchParams();
  const focusOrder = !posReview && params.get('order');
  const [type, setType] = useState('');
  const [cashier, setCashier] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [status, setStatus] = useState('');
  const [view, setView] = useState(null);
  const [trackingNumber, setTrackingNumber] = useState('');

  const uName = (id) => users.find((u) => u.id === id)?.full_name;
  const rows = orders.filter(order => {
    if (focusOrder && String(order.id) !== focusOrder) return false;
    const channel = posReview ? 'POS' : type;
    const day = shopDay(order.created_at);
    return (!channel || order.order_type === channel) && (!status || order.status === status)
      && (!cashier || order.staff_id === Number(cashier)) && (!from || day >= from) && (!to || day <= to);
  });
  const completed = rows.filter(row => row.status === 'COMPLETED');
  const cashierTotals = new Map();
  for (const row of completed) {
    cashierTotals.set(row.staff_id, (cashierTotals.get(row.staff_id) ?? 0) + Number(row.total_amount));
  }
  const cashierSales = [...cashierTotals].map(([id, value]) => ({ label: uName(id) || 'Unassigned', value }))
    .sort((a, b) => b.value - a.value);
  const setOrderStatus = async (o, s, tracking_number) => {
    const saved = await api.put(`/orders/${o.id}`, { status: s, tracking_number });
    setOrders(orders.map((x) => (x.id === saved.id ? saved : x)));
    setView(saved);
    toast(`ORD-${saved.id} is now ${s.replaceAll('_', ' ').toLowerCase()}`);
  };
  const cancelOrder = async (order) => {
    if (await ask({ title: `Cancel ORD-${order.id}?`, message: 'Any paid stock goes back on the shelf and the customer is told. This cannot be undone.', confirm: 'Cancel this order', danger: true })) await setOrderStatus(order, 'CANCELLED');
  };
  const voidPosSale = async (order) => {
    const reason = await ask({ title: `Void ORD-${order.id}?`, message: 'The stock goes back on the shelf and the sale leaves the totals.', input: { label: 'Reason', required: true }, confirm: 'Void sale', danger: true });
    if (!reason) return;
    const saved = await api.post(`/orders/${order.id}/void`, { reason });
    setOrders(orders.map((row) => row.id === saved.id ? saved : row));
    setView(saved);
  };

  return (
    <>
      <PageHeader title={posReview ? 'Counter Sales' : 'Orders'}
        subtitle={posReview ? 'Compare cashier sales, inspect receipts and review corrections.' : 'Customer orders and fulfilment'}
        actions={!posReview && <Link to="/admin/pos" className="btn">{user.role_id === ROLE.MANAGER ? 'Counter Sales' : 'New POS sale'}</Link>} />
      <div className="toolbar report-filters">
        {focusOrder && <button className="btn btn-ghost" onClick={() => setParams({})}>ORD-{focusOrder} × Show all orders</button>}
        {posReview ? <>
          <label>Cashier<select value={cashier} onChange={e => setCashier(e.target.value)}><option value="">All cashiers</option>
            {users.filter(u => orders.some(o => o.order_type === 'POS' && o.staff_id === u.id)).map(u => <option key={u.id} value={u.id}>{u.full_name}</option>)}</select></label>
          <label>From<input type="date" value={from} max={to} onChange={e => setFrom(e.target.value)} /></label>
          <label>To<input type="date" value={to} min={from} onChange={e => setTo(e.target.value)} /></label>
        </> : <select aria-label="Channel" value={type} onChange={e => setType(e.target.value)}><option value="">All channels</option><option>POS</option><option>ONLINE</option></select>}
        <select aria-label="Sale status" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All statuses</option>{(posReview ? ['COMPLETED', 'CANCELLED'] : ['PENDING', 'PAID', 'PROCESSING', 'READY_FOR_PICKUP', 'SHIPPED', 'DELIVERED', 'COMPLETED', 'CANCELLED']).map((s) => <option key={s} value={s}>{s.replaceAll('_', ' ')}</option>)}</select>
      </div>
      {posReview && <>
        <div className="grid grid-3 mb"><StatCard label="Completed sales" value={completed.length} />
          <StatCard label="POS revenue" value={rm(completed.reduce((sum, row) => sum + Number(row.total_amount), 0))} tone="accent" />
          <StatCard label="Voided sales" value={rows.filter(row => row.status === 'CANCELLED').length} /></div>
        <Card className="mb" title="Revenue by cashier"><BarList data={cashierSales} format={rm} /></Card>
      </>}
      <Table
        columns={[
          { key: 'id', label: 'Order', render: (r) => <span className="mono">ORD-{r.id}</span> },
          { key: 'created_at', label: 'Date', render: (r) => <span className="muted nowrap">{when(r.created_at)}</span> },
          { key: 'order_type', label: 'Channel', render: (r) => <Badge tone={r.order_type === 'POS' ? 'grey' : 'blue'}>{r.order_type}</Badge> },
          { key: 'who', label: 'Customer / Staff', render: (r) => r.customer_id ? uName(r.customer_id) : <span className="muted">Walk-in · {uName(r.staff_id)}</span> },
          { key: 'payment_method', label: 'Payment', render: (r) => <span className="mono">{r.payment_method}</span> },
          { key: 'delivery_method', label: 'Fulfilment', render: (r) => r.order_type === 'ONLINE' ? <span>{r.delivery_method}{r.tracking_number && <small className="muted" style={{ display: 'block' }}>Tracking: {r.tracking_number}</small>}</span> : 'Shop sale' },
          { key: 'status', label: 'Status', render: (r) => <StatusBadge s={r.status} /> },
          { key: 'total_amount', label: 'Total', align: 'right', render: (r) => <strong>{rm(r.total_amount)}</strong> },
          { key: 'a', label: '', align: 'right', render: (r) => <button className="link-btn" onClick={() => { setView(r); setTrackingNumber(r.tracking_number ?? ''); }}>View</button> },
        ]}
        rows={[...rows].reverse()}
      />

      <Modal open={!!view} title={view ? `ORD-${view.id}` : ''} onClose={() => setView(null)}
        footer={view && <>
          {view.order_type === 'ONLINE' && view.delivery_method === 'COURIER' && ['PAID', 'PROCESSING'].includes(view.status) && <button className="btn" disabled={!trackingNumber.trim()} onClick={() => setOrderStatus(view, 'SHIPPED', trackingNumber.trim())}>Mark shipped</button>}
          {view.status === 'SHIPPED' && <button className="btn btn-green" onClick={() => setOrderStatus(view, 'DELIVERED')}>Mark delivered</button>}
          {view.order_type === 'ONLINE' && view.delivery_method === 'PICKUP' && ['PAID', 'PROCESSING'].includes(view.status) && <button className="btn btn-green" onClick={() => setOrderStatus(view, 'READY_FOR_PICKUP')}>Mark ready for pickup</button>}
          {view.order_type === 'ONLINE' && view.delivery_method === 'PICKUP' && view.status === 'READY_FOR_PICKUP' && <button className="btn btn-ghost" onClick={() => setOrderStatus(view, 'COMPLETED')}>Confirm customer pickup</button>}
          {view.order_type === 'ONLINE' && view.delivery_method === 'COURIER' && view.status === 'DELIVERED' && <button className="btn btn-ghost" onClick={() => setOrderStatus(view, 'COMPLETED')}>Complete order</button>}
          {view.order_type === 'ONLINE' && ['PENDING', 'PAID', 'PROCESSING'].includes(view.status) && <button className="btn btn-danger" onClick={() => cancelOrder(view)}>Cancel order</button>}
          {user?.role_id === ROLE.MANAGER && view.order_type === 'POS' && view.status === 'COMPLETED' && <button className="btn btn-danger" onClick={() => voidPosSale(view)}>Void POS sale</button>}
          {!['CANCELLED', 'PENDING'].includes(view.status) && <Link className="btn" to={`/admin/receipts/${view.id}`}>View receipt</Link>}
          {invoices.filter(i => i.order_id === view.id).map(i => <Link key={i.id} className="btn btn-ghost" to={`/admin/e-invoices/${i.id}`}>View e-invoice</Link>)}
        </>}>
        {view && (
          <>
            <p className="muted" style={{ marginTop: 0 }}>{when(view.created_at)} · {view.order_type} · {view.payment_method} · <StatusBadge s={view.status} /></p>
            {view.order_type === 'ONLINE' && <section className="order-shipping-details"><h3>{view.delivery_method === 'COURIER' ? 'Delivery details' : 'Shop pick-up'}</h3>{view.delivery_method === 'COURIER' ? <><p><strong>Ship to:</strong> {view.shipping_address || 'Address not recorded'}</p><p><strong>Contact:</strong> {view.shipping_phone || '—'}</p>{['PAID', 'PROCESSING'].includes(view.status) && <Field label="Courier tracking number"><input value={trackingNumber} onChange={(event) => setTrackingNumber(event.target.value)} placeholder="Enter the tracking number before marking shipped" /></Field>}{view.tracking_number && <p><strong>Tracking:</strong> {view.tracking_number}</p>}{view.shipped_at && <p><strong>Shipped:</strong> {view.shipped_at}</p>}</> : <p>{view.status === 'READY_FOR_PICKUP' ? 'Packed and waiting for the customer to collect it.' : view.status === 'COMPLETED' ? 'Customer pickup confirmed.' : 'Customer will collect the order from the shop.'}</p>}</section>}
            <Table
              columns={[
                { key: 'p', label: 'Part', render: (r) => products.find((p) => p.id === r.product_id)?.name },
                { key: 'quantity', label: 'Qty', align: 'right' },
                { key: 'unit_price', label: 'Unit', align: 'right', render: (r) => rm(r.unit_price) },
                { key: 't', label: 'Line total', align: 'right', render: (r) => rm(r.unit_price * r.quantity) },
              ]}
              rows={items.filter((i) => i.order_id === view.id)}
            />
            <div className="totals"><div className="grand"><span>Total</span><span>{rm(view.total_amount)}</span></div></div>
          </>
        )}
      </Modal>
    </>
  );
}
