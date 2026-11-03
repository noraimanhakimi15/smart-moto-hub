import { Card, Table } from '../../../components/ui.jsx';
import { StatusBadge } from '../../../pages/DashboardPage.jsx';
import { useApi, rm } from '../../../hooks/useApi.js';
import { useAuth } from '../../../context/auth.js';

// MODULE 3 — customer's own orders + e-invoice download
export default function MyOrdersPage() {
  const { user } = useAuth();
  const [orders] = useApi('/orders');
  const [invoices] = useApi('/e-invoices');
  const mine = orders.filter((o) => o.customer_id === user?.id);
  return (
    <Card title="My orders">
      <Table
        empty="No orders yet."
        columns={[
          { key: 'id', label: 'Order', render: (r) => <span className="mono">ORD-{r.id}</span> },
          { key: 'created_at', label: 'Date' },
          { key: 'payment_method', label: 'Payment' },
          { key: 'status', label: 'Status', render: (r) => <StatusBadge s={r.status} /> },
          { key: 'total_amount', label: 'Total', align: 'right', render: (r) => rm(r.total_amount) },
          { key: 'inv', label: 'e-Invoice', align: 'right', render: (r) => { const i = invoices.find((x) => x.order_id === r.id); return i ? <a className="link-btn">{i.invoice_no}</a> : <span className="muted">—</span>; } },
        ]}
        rows={mine}
      />
    </Card>
  );
}
