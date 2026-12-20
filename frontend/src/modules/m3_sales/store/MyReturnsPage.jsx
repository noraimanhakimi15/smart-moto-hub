import { useMemo, useState } from 'react';
import { Badge, Card, Field, Modal, PageHeader, Table } from '../../../components/ui.jsx';
import { api } from '../../../api/client.js';
import { useAuth } from '../../../context/auth.js';
import { useApi, rm, when } from '../../../hooks/useApi.js';

const REASONS = ['Wrong item or variation', 'Damaged or defective', 'Missing item or parts', 'No longer needed', 'Other'];
const tone = (status) => ({ REQUESTED: 'amber', APPROVED: 'blue', REJECTED: 'red', REFUNDED: 'green' })[status] ?? 'grey';

// Same 7-day rule as the server, so old orders do not offer a return that will be refused.
const withinReturnWindow = (order) => {
  const from = new Date(`${String(order.delivered_at ?? order.created_at).slice(0, 19).replace(' ', 'T')}Z`).getTime();
  return from >= Date.now() + (order.delivered_at ? 8 * 3600e3 : 0) - 7 * 864e5;
};

export default function MyReturnsPage() {
  const { user } = useAuth();
  const [orders] = useApi('/orders');
  const [items] = useApi('/order-items');
  const [products] = useApi('/products');
  const [returns, setReturns] = useApi('/returns');
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [itemId, setItemId] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [reason, setReason] = useState(REASONS[0]);
  const [description, setDescription] = useState('');
  const [evidenceUrl, setEvidenceUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const mine = orders.filter((order) => order.customer_id === user?.id);
  const availableItems = items.map(item => ({
    ...item,
    remaining: item.quantity - returns.reduce((count, request) =>
      request.order_item_id === item.id && request.status !== 'REJECTED' ? count + request.quantity : count, 0),
  })).filter(item => item.remaining > 0);
  const eligible = mine.filter((order) => availableItems.some(item => item.order_id === order.id) && order.order_type === 'ONLINE' && ['DELIVERED', 'COMPLETED'].includes(order.status) && withinReturnWindow(order));
  const requestItems = selectedOrder ? availableItems.filter((item) => item.order_id === selectedOrder.id) : [];
  const selectedItem = requestItems.find((item) => item.id === Number(itemId));
  const myReturns = useMemo(() => returns.filter((row) => row.customer_id === user?.id), [returns, user?.id]);

  const startRequest = (order) => {
    const orderItems = availableItems.filter((item) => item.order_id === order.id);
    setSelectedOrder(order);
    setItemId(orderItems[0] ? String(orderItems[0].id) : '');
    setQuantity(1); setReason(REASONS[0]); setDescription(''); setEvidenceUrl(''); setError('');
  };
  const submit = async () => {
    if (!selectedOrder || !selectedItem || !description.trim()) return;
    setBusy(true); setError('');
    try {
      const created = await api.post(`/orders/${selectedOrder.id}/returns`, {
        order_item_id: selectedItem.id, quantity, reason, description: description.trim(), evidence_url: evidenceUrl.trim(),
      });
      setReturns((current) => [created, ...current]);
      setSelectedOrder(null);
    } catch (cause) { setError(cause.message || 'Could not submit the return request.'); }
    finally { setBusy(false); }
  };
  const itemLabel = (item) => {
    const product = products.find((row) => row.id === item.product_id);
    const options = Object.values(item.selected_options ?? {}).join(' · ');
    return `${product?.name ?? `Product #${item.product_id}`}${options ? ` · ${options}` : ''}`;
  };

  return <>
    <PageHeader module="Customer account" title="Returns & refunds" subtitle="Request help with an online order and follow the shop’s decision." />
    <Card title="Eligible orders">
      {!eligible.length ? <p className="muted">Delivered or completed online orders can be submitted within 7 days.</p> : <Table
        columns={[
          { key: 'id', label: 'Order', render: (row) => <span className="mono">ORD-{row.id}</span> },
          { key: 'created_at', label: 'Order date', render: (row) => <span className="nowrap">{when(row.created_at)}</span> },
          { key: 'status', label: 'Status', render: (row) => <Badge tone={tone(row.status)}>{row.status}</Badge> },
          { key: 'total_amount', label: 'Total', align: 'right', render: (row) => rm(row.total_amount) },
          { key: 'action', label: '', align: 'right', render: (row) => <button className="btn btn-sm" onClick={() => startRequest(row)}>Request return</button> },
        ]}
        rows={eligible}
      />}
    </Card>
    <Card title="Return request history">
      <Table empty="You haven’t requested a return yet." columns={[
        { key: 'id', label: 'Request', render: (row) => <span className="mono">RET-{row.id}</span> },
        { key: 'order_id', label: 'Order', render: (row) => `ORD-${row.order_id}` },
        { key: 'item', label: 'Item', render: (row) => itemLabel(items.find((item) => item.id === row.order_item_id) ?? { product_id: 0 }) },
        { key: 'quantity', label: 'Qty', align: 'right' },
        { key: 'reason', label: 'Reason' },
        { key: 'staff_note', label: 'Shop response', render: row => row.staff_note || '—' },
        { key: 'refund_amount', label: 'Refund', align: 'right', render: (row) => row.refund_amount > 0 ? rm(row.refund_amount) : '—' },
        { key: 'status', label: 'Status', render: (row) => <Badge tone={tone(row.status)}>{row.status}</Badge> },
        { key: 'created_at', label: 'Requested', render: (row) => when(row.created_at) },
      ]} rows={myReturns} />
    </Card>
    <Modal open={!!selectedOrder} title={selectedOrder ? `Return request · ORD-${selectedOrder.id}` : ''} onClose={() => !busy && setSelectedOrder(null)} footer={<><button className="btn btn-ghost" disabled={busy} onClick={() => setSelectedOrder(null)}>Cancel</button><button className="btn" disabled={busy || !selectedItem || !description.trim()} onClick={submit}>{busy ? 'Submitting…' : 'Submit request'}</button></>}>
      {selectedOrder && <div className="form-grid">
        {error && <p className="booking-error full" role="alert">{error}</p>}
        <div className="full muted">Requests must be made within 7 days of delivery or completion. Refunds are simulated. No funds are transferred.</div>
        <div className="full"><Field label="Order item"><select value={itemId} onChange={(event) => { setItemId(event.target.value); setQuantity(1); }}>{requestItems.map((item) => <option key={item.id} value={item.id}>{itemLabel(item)} · {item.remaining} eligible</option>)}</select></Field></div>
        <Field label="Quantity"><input type="number" min="1" max={selectedItem?.remaining ?? 1} value={quantity} onChange={(event) => setQuantity(Math.max(1, Math.min(selectedItem?.remaining ?? 1, Math.floor(Number(event.target.value)) || 1)))} /></Field>
        <Field label="Reason"><select value={reason} onChange={(event) => setReason(event.target.value)}>{REASONS.map((entry) => <option key={entry}>{entry}</option>)}</select></Field>
        <div className="full"><Field label="Describe the issue"><textarea rows={4} maxLength={1000} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Tell the shop what happened." /></Field></div>
        <div className="full"><Field label="Evidence image URL (optional)"><input type="url" maxLength={500} value={evidenceUrl} onChange={(event) => setEvidenceUrl(event.target.value)} placeholder="https://…" /></Field></div>
      </div>}
    </Modal>
  </>;
}
