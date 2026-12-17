import { Link } from 'react-router-dom';
import { PageHeader, Table } from '../../components/ui.jsx';
import { useApi, rm, when } from '../../hooks/useApi.js';

export default function ReceiptsPage() {
  const [orders] = useApi('/orders');
  const [invoices] = useApi('/e-invoices');
  const paid = orders.filter(row => !['PENDING', 'CANCELLED'].includes(row.status));
  return <>
    <PageHeader module="Module 3" title="Payment receipts" subtitle="Receipts for every paid sale, and e-invoices where the buyer asked for one" />
    <Table rows={paid.slice().reverse()} empty="No paid sales yet." columns={[
      { key: 'id', label: 'Order', render: row => `ORD-${row.id}` },
      { key: 'created_at', label: 'Order date', render: row => <span className="muted nowrap">{when(row.created_at)}</span> }, { key: 'payment_method', label: 'Payment' },
      { key: 'total_amount', label: 'Paid', align: 'right', render: row => rm(row.total_amount) },
      { key: 'receipt', label: 'Receipt', render: row => <Link className="link-btn" to={`/admin/receipts/${row.id}`}>View receipt</Link> },
      { key: 'invoice', label: 'E-invoice', render: row => {
        const invoice = invoices.find(entry => entry.order_id === row.id);
        return invoice ? <Link className="link-btn" to={`/admin/e-invoices/${invoice.id}`}>View e-invoice</Link> : '—';
      } },
    ]} />
  </>;
}
