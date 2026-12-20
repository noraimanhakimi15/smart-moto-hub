import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Card, Table } from '../../../components/ui.jsx';
import { StatusBadge } from '../../../pages/DashboardPage.jsx';
import { ask, toast } from '../../../components/dialog.js';
import { useApi, rm, when } from '../../../hooks/useApi.js';
import { useAuth } from '../../../context/auth.js';
import { api } from '../../../api/client.js';

// MODULE 3 — customer's own orders and invoice access.
export default function MyOrdersPage() {
  const { user } = useAuth();
  const [orders, setOrders] = useApi('/orders');
  const [invoices] = useApi('/e-invoices');
  const mine = orders.filter((o) => o.customer_id === user?.id).sort((a, b) => b.id - a.id);
  const waitingForPayment = mine.some(order => order.status === 'PENDING');
  useEffect(() => {
    if (!waitingForPayment) return;
    let active = true;
    const refresh = window.setInterval(() => {
      api.get('/orders').then(rows => { if (active) setOrders(rows); }).catch(() => {});
    }, 5000);
    return () => { active = false; window.clearInterval(refresh); };
  }, [waitingForPayment, setOrders]);
  const cancelPending = async (order) => {
    if (!await ask({ title: `Cancel ORD-${order.id}?`, message: 'This order has not been paid yet.', confirm: 'Cancel this order', danger: true })) return;
    const updated = await api.post(`/orders/${order.id}/cancel`, {});
    setOrders(orders.map((row) => (row.id === updated.id ? updated : row)));
    toast(`ORD-${updated.id} cancelled`);
  };
  return (
    <Card title="My orders">
      <Table
        empty="No orders yet."
        columns={[
          { key: 'id', label: 'Order', render: (r) => (
            <div className="order-reference">
              <span className="mono">ORD-{r.id}</span>
              {!['PENDING', 'CANCELLED'].includes(r.status) && (
                <Link className="link-btn order-receipt-link" to={`/shop/receipts/${r.id}`}>View receipt</Link>
              )}
            </div>
          ) },
          { key: 'created_at', label: 'Date', render: (r) => <span className="nowrap">{when(r.created_at)}</span> },
          { key: 'payment_method', label: 'Payment' },
          { key: 'status', label: 'Status', render: (r) => r.status === 'PENDING' ? 'Waiting to pay' : <StatusBadge s={r.status} /> },
          { key: 'delivery', label: 'Delivery / tracking', render: (r) => r.delivery_method === 'COURIER' ? <><span>{r.shipping_address}</span>{r.tracking_number && <strong style={{ display: 'block' }}>Tracking: {r.tracking_number}</strong>}</> : r.order_type === 'ONLINE' ? 'Shop pick-up' : '—' },
          { key: 'total_amount', label: 'Total', align: 'right', render: (r) => rm(r.total_amount) },
          { key: 'inspection', label: 'Workshop', render: r => !['CANCELLED','PENDING'].includes(r.status) && <div className="order-reference">
            <Link className="link-btn" to={`/shop/book?order=${r.id}`}>Book installation</Link>
            <Link className="link-btn" to={`/shop/book?trade=1&order=${r.id}`}>Book inspection</Link>
          </div> },
          { key: 'inv', label: 'e-Invoice', align: 'right', render: (r) => { const i = invoices.find((x) => x.order_id === r.id); return i ? <Link className="link-btn" to={`/shop/invoices/${i.id}`}>{i.invoice_no}</Link> : <span className="muted">—</span>; } },
          { key: 'actions', label: '', align: 'right', render: (r) => r.status === 'PENDING' ? <button className="link-btn danger" onClick={() => cancelPending(r)}>Cancel pending</button> : null },
        ]}
        rows={mine}
      />
    </Card>
  );
}
