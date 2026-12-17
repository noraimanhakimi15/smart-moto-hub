import { ask, toast } from '../../components/dialog.js';
import { useMemo, useState } from 'react';
import { Badge, PageHeader, Table } from '../../components/ui.jsx';
import { api } from '../../api/client.js';
import { useApi } from '../../hooks/useApi.js';
import { rm } from '../../hooks/useApi.js';

const tone = (status) => ({ REQUESTED: 'amber', APPROVED: 'blue', REJECTED: 'red', REFUNDED: 'green' })[status] ?? 'grey';

export default function ReturnsAdminPage() {
  const [returns, setReturns] = useApi('/returns');
  const [items] = useApi('/order-items');
  const [products] = useApi('/products');
  const [users] = useApi('/users');
  const [filter, setFilter] = useState('');
  const [error, setError] = useState('');
  const rows = useMemo(() => returns.filter((row) => !filter || row.status === filter), [returns, filter]);
  const itemFor = (returnRow) => items.find((item) => item.id === returnRow.order_item_id);
  const productFor = (returnRow) => products.find((product) => product.id === itemFor(returnRow)?.product_id);
  const decide = async (row, status) => {
    const staffNote = await ask({ title: `${status === 'APPROVED' ? 'Approve' : 'Reject'} RET-${row.id}?`, input: { label: 'Note for the customer (optional)' }, confirm: status === 'APPROVED' ? 'Approve return' : 'Reject return', danger: status === 'REJECTED' });
    if (staffNote === null) return;
    setError('');
    try {
      const saved = await api.put(`/returns/${row.id}/decision`, { status, staff_note: staffNote });
      setReturns((current) => current.map((entry) => entry.id === saved.id ? saved : entry));
      toast(`RET-${saved.id} ${saved.status.toLowerCase()}`);
    } catch (cause) { setError(cause.message || 'Could not update the return request.'); }
  };
  const refund = async (row) => {
    if (!await ask({ title: `Refund ${rm(row.refund_amount)}?`, message: `This records a demo refund for ORD-${row.order_id}. No real money moves.`, confirm: 'Record demo refund' })) return;
    setError('');
    try {
      const result = await api.post(`/returns/${row.id}/simulate-refund`, {});
      setReturns((current) => current.map((entry) => entry.id === result.return_request.id ? result.return_request : entry));
      toast('Demo refund recorded');
    } catch (cause) { setError(cause.message || 'Could not record the demo refund.'); }
  };

  return <>
    <PageHeader module="Module 3" title="Returns & refunds" subtitle="Review customer requests and record demo resolutions." />
    {error && <p className="booking-error" role="alert">{error}</p>}
    <div className="toolbar"><select aria-label="Filter return requests" value={filter} onChange={(event) => setFilter(event.target.value)}><option value="">All statuses</option>{['REQUESTED', 'APPROVED', 'REJECTED', 'REFUNDED'].map((status) => <option key={status}>{status}</option>)}</select></div>
    <Table empty="No return requests." columns={[
      { key: 'id', label: 'Request', render: (row) => <span className="mono">RET-{row.id}</span> },
      { key: 'order_id', label: 'Order', render: (row) => `ORD-${row.order_id}` },
      { key: 'customer_id', label: 'Customer', render: (row) => users.find((user) => user.id === row.customer_id)?.full_name ?? `#${row.customer_id}` },
      { key: 'product', label: 'Part', render: (row) => { const item = itemFor(row); const options = Object.entries(item?.selected_options ?? {}).map(([name, value]) => `${name}: ${value}`).join(' · '); return <>{productFor(row)?.name ?? '—'}{options && <small className="muted" style={{ display: 'block' }}>{options}</small>}</>; } },
      { key: 'quantity', label: 'Qty', align: 'right' },
      { key: 'reason', label: 'Reason', render: (row) => <><strong>{row.reason}</strong><small className="muted" style={{ display: 'block', maxWidth: 260 }}>{row.description}</small>{row.evidence_url && <a href={row.evidence_url} target="_blank" rel="noreferrer">View evidence</a>}</> },
      { key: 'refund_amount', label: 'Refund', align: 'right', render: (row) => row.status === 'REQUESTED' ? <span className="muted">After approval</span> : row.status === 'REJECTED' ? '—' : rm(row.refund_amount) },
      { key: 'status', label: 'Status', render: (row) => <Badge tone={tone(row.status)}>{row.status}</Badge> },
      { key: 'actions', label: '', align: 'right', render: (row) => row.status === 'REQUESTED' ? <div className="row-actions"><button className="link-btn" onClick={() => decide(row, 'APPROVED')}>Approve</button><button className="link-btn danger" onClick={() => decide(row, 'REJECTED')}>Reject</button></div> : row.status === 'APPROVED' ? <button className="btn btn-sm" onClick={() => refund(row)}>Record demo refund</button> : null },
    ]} rows={rows} />
    <p className="muted">Refund actions are simulation records only. No payment provider or bank transfer is contacted.</p>
  </>;
}
