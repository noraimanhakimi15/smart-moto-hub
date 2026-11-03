import { Link } from 'react-router-dom';
import { PageHeader, StatCard, Card, Table, Badge } from '../components/ui.jsx';
import { useApi, rm } from '../hooks/useApi.js';

// Overview pulling one headline number from each module.
export default function DashboardPage() {
  const [products] = useApi('/products');
  const [orders] = useApi('/orders');
  const [batches] = useApi('/batch-orders');
  const [chats] = useApi('/chat-logs');

  const lowStock = products.filter((p) => p.stock_qty <= p.reorder_level);
  const revenue = orders.filter((o) => o.status !== 'CANCELLED').reduce((s, o) => s + o.total_amount, 0);
  const tripsSaved = batches.reduce((s, b) => s + (b.separate_trips - b.batched_trips), 0);

  return (
    <>
      <PageHeader title="Dashboard" subtitle="Today at X-One Motorsport" actions={<Link to="/admin/pos" className="btn">+ New sale</Link>} />
      <div className="grid grid-4 mb">
        <StatCard label="Revenue (month)" value={rm(revenue)} hint={`${orders.length} orders`} tone="accent" />
        <StatCard label="Low / out of stock" value={lowStock.length} hint="at or below re-order level" tone="red" />
        <StatCard label="AI consultations" value={chats.length} hint="this week" tone="blue" />
        <StatCard label="Delivery trips saved" value={tripsSaved} hint="via supplier batching" tone="green" />
      </div>
      <div className="grid grid-2-1">
        <Card title="Recent orders" actions={<Link to="/admin/orders" className="link-btn">View all</Link>}>
          <Table
            columns={[
              { key: 'id', label: 'Order', render: (r) => <span className="mono">ORD-{r.id}</span> },
              { key: 'order_type', label: 'Type', render: (r) => <Badge tone={r.order_type === 'POS' ? 'grey' : 'blue'}>{r.order_type}</Badge> },
              { key: 'status', label: 'Status', render: (r) => <StatusBadge s={r.status} /> },
              { key: 'total_amount', label: 'Total', align: 'right', render: (r) => rm(r.total_amount) },
            ]}
            rows={orders.slice(-5).reverse()}
          />
        </Card>
        <Card title="Needs re-order" actions={<Link to="/admin/products" className="link-btn">Inventory</Link>}>
          <Table
            columns={[
              { key: 'name', label: 'Part' },
              { key: 'stock_qty', label: 'Qty', align: 'right', render: (r) => <Badge tone={r.stock_qty === 0 ? 'red' : 'amber'}>{r.stock_qty}</Badge> },
            ]}
            rows={lowStock}
          />
        </Card>
      </div>
    </>
  );
}

export function StatusBadge({ s }) {
  const tone = { PENDING: 'amber', PAID: 'blue', COMPLETED: 'green', CANCELLED: 'red' }[s] ?? 'grey';
  return <Badge tone={tone}>{s}</Badge>;
}
