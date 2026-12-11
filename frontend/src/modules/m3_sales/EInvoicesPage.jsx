import { Link } from 'react-router-dom';
import { PageHeader, Table } from '../../components/ui.jsx';
import { useApi, rm } from '../../hooks/useApi.js';

export default function ReceiptsPage() {
  const [orders] = useApi('/orders');
  const [invoices] = useApi('/e-invoices');
  const paid = orders.filter(row => !['PENDING', 'CANCELLED'].includes(row.status));
  return <>
    <PageHeader title="Payment receipts" />
    <Table rows={paid.slice().reverse()} empty="No paid sales yet." columns={[
      { key: 'id', label: 'Order', render: row => `ORD-${row.id}` },
      { key: 'created_at', label: 'Order date' }, { key: 'payment_method', label: 'Payment' },
      { key: 'total_amount', label: 'Paid', render: row => rm(row.total_amount) },
      { key: 'receipt', label: 'Receipt', render: row => <Link to={`/admin/receipts/${row.id}`}>View receipt</Link> },
      { key: 'invoice', label: 'E-invoice', render: row => {
        const invoice = invoices.find(entry => entry.order_id === row.id);
        return invoice ? <Link to={`/admin/e-invoices/${invoice.id}`}>View e-invoice</Link> : '—';
      } },
    ]} />
  </>;
}
