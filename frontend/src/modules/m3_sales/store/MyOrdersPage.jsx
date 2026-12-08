import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Card, Table } from '../../../components/ui.jsx';
import { StatusBadge } from '../../../pages/DashboardPage.jsx';
import { useApi, rm } from '../../../hooks/useApi.js';
import { useAuth } from '../../../context/auth.js';
import { api, completeSandboxPayment } from '../../../api/client.js';

// MODULE 3 — customer's own orders and invoice access.
export default function MyOrdersPage() {
  const { user } = useAuth();
  const [orders, setOrders] = useApi('/orders');
  const [invoices] = useApi('/e-invoices');
  const [error, setError] = useState('');
  const [payingOrderId, setPayingOrderId] = useState(null);
  const mine = orders.filter((o) => o.customer_id === user?.id);
  const cancelPending = async (order) => {
    if (!window.confirm(`Cancel pending order ORD-${order.id}?`)) return;
    setError('');
    try {
      const updated = await api.post(`/orders/${order.id}/cancel`, {});
      setOrders((current) => current.map((row) => (row.id === updated.id ? updated : row)));
    } catch (cause) {
      setError(cause.message || 'Could not cancel the pending order.');
    }
  };
  const payPendingOrder = async (order) => {
    setError('');
    setPayingOrderId(order.id);
    try {
      const result = await completeSandboxPayment('ORDER', order.id);
      setOrders((current) => current.map((row) => (row.id === result.order.id ? result.order : row)));
    } catch (cause) {
      setError(cause.message || 'Could not complete the order payment.');
    } finally {
      setPayingOrderId(null);
    }
  };
  return (
    <Card title="My orders">
      <p className="muted">Complete pending online orders here. FPX sandbox payments do not charge real funds.</p>
      {error && <p className="booking-error" role="alert">{error}</p>}
      <Table
        empty="No orders yet."
        columns={[
          { key: 'id', label: 'Order', render: (r) => <span className="mono">ORD-{r.id}</span> },
          { key: 'created_at', label: 'Date' },
          { key: 'payment_method', label: 'Payment' },
          { key: 'status', label: 'Status', render: (r) => <StatusBadge s={r.status} /> },
          { key: 'delivery', label: 'Delivery / tracking', render: (r) => r.delivery_method === 'COURIER' ? <><span>{r.shipping_address}</span>{r.tracking_number && <strong style={{ display: 'block' }}>Tracking: {r.tracking_number}</strong>}</> : r.order_type === 'ONLINE' ? 'Shop pick-up' : '—' },
          { key: 'total_amount', label: 'Total', align: 'right', render: (r) => rm(r.total_amount) },
          { key: 'inv', label: 'e-Invoice', align: 'right', render: (r) => { const i = invoices.find((x) => x.order_id === r.id); return i ? <Link className="link-btn" to={`/shop/invoices/${i.id}`}>{i.invoice_no}</Link> : <span className="muted">—</span>; } },
          { key: 'actions', label: '', align: 'right', render: (r) => r.order_type === 'ONLINE' && r.status === 'PENDING' ? <div className="row-actions"><button className="link-btn" disabled={payingOrderId === r.id} onClick={() => payPendingOrder(r)}>{payingOrderId === r.id ? 'Processing…' : `Pay ${rm(r.total_amount)} with FPX`}</button><button className="link-btn danger" disabled={payingOrderId === r.id} onClick={() => cancelPending(r)}>Cancel</button></div> : null },
        ]}
        rows={mine}
      />
    </Card>
  );
}
