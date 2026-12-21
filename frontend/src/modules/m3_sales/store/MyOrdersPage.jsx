import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Card, Table, Modal } from '../../../components/ui.jsx';
import { StatusBadge } from '../../../pages/DashboardPage.jsx';
import { ask, toast } from '../../../components/dialog.js';
import { useApi, rm, when } from '../../../hooks/useApi.js';
import { useAuth } from '../../../context/auth.js';
import { api } from '../../../api/client.js';

import { useCart } from '../../../context/cart.js';
import { BANKS, cartSignature, paymentDeadline } from './payment.js';

function ResumePayment({ order, close, paid }) {
  const [bank, setBank] = useState('');
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const seconds = Math.max(0, Math.ceil((paymentDeadline(order) - now) / 1000));
  const pointsOnly = Number(order.total_amount) === 0;
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const confirm = async () => {
    if (!seconds || busy || (!pointsOnly && !bank)) return;
    setBusy(true);
    try {
      const result = await api.post(`/orders/${order.id}/simulate-payment`, { bank: pointsOnly ? 'POINTS' : bank });
      paid(result.order);
    } catch { /* The API displays the error. */ }
    finally { setBusy(false); }
  };
  return <Modal open title={`Pay ORD-${order.id}`} onClose={() => { if (!busy) close(); }}>
    <p>{order.delivery_method === 'COURIER' ? order.shipping_address : 'Shop pick-up'} · <strong>{rm(order.total_amount)}</strong></p>
    <p>{seconds ? `Time remaining ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}` : 'Payment window expired'}</p>
    {!pointsOnly && <label>Simulated bank
      <select value={bank} onChange={event => setBank(event.target.value)}>
        <option value="">Choose a bank</option>
        {BANKS.map(name => <option key={name}>{name}</option>)}
      </select>
    </label>}
    <p className="muted">Training checkout. No bank account will be charged.</p>
    <button className="btn" disabled={busy || !seconds || (!bank && !pointsOnly)} onClick={confirm}>
      Confirm demo payment {rm(order.total_amount)}
    </button>
  </Modal>;
}
export default function MyOrdersPage() {
  const { user } = useAuth();
  const { items, clear } = useCart();
  const [payId, setPayId] = useState(null);
  const [orders, setOrders, loading] = useApi('/orders');
  const [invoices, setInvoices] = useApi('/e-invoices');
  const mine = orders.filter((o) => o.customer_id === user?.id).sort((a, b) => b.id - a.id);
  const pending = mine.find(order => order.id === payId && order.status === 'PENDING');
  const paid = updated => {
    setOrders(rows => rows.map(row => row.id === updated.id ? updated : row));
    setPayId(null);
    try {
      const key = 'checkout-' + user.id;
      const snapshot = JSON.parse(sessionStorage.getItem(key));
      if (snapshot?.id === updated.id) {
        if (snapshot.cart === cartSignature(items)) clear();
        sessionStorage.removeItem(key);
      }
    } catch { /* Keep the cart when its contents cannot be verified. */ }
    toast(`ORD-${updated.id} paid. Your receipt is ready.`);
    api.get('/e-invoices').then(setInvoices).catch(() => {});
  };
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
      <div className="row-actions mb">
        <Link className="link-btn" to="/shop/returns">Returns & refunds</Link>
        <Link className="link-btn" to="/shop/bookings">My bookings</Link>
      </div>
      {pending && <ResumePayment key={pending.id} order={pending} close={() => setPayId(null)} paid={paid} />}
      <Table
        empty={loading ? "Loading orders…" : <Link to="/shop">No orders yet. Browse parts →</Link>}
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
          { key: 'payment_method', label: 'Payment', render: r => r.payment_method === 'FPX_SANDBOX' ? 'FPX simulation' : r.payment_method },
          { key: 'status', label: 'Status', render: (r) => r.status === 'PENDING' ? 'Waiting to pay' : <StatusBadge s={r.status} /> },
          { key: 'delivery', label: 'Delivery / tracking', render: (r) => r.delivery_method === 'COURIER' ? <><span>{r.shipping_address}</span>{r.tracking_number && <strong style={{ display: 'block' }}>Tracking: {r.tracking_number}</strong>}</> : r.order_type === 'ONLINE' ? 'Shop pick-up' : '—' },
          { key: 'total_amount', label: 'Total', align: 'right', render: (r) => rm(r.total_amount) },
          { key: 'inspection', label: 'Workshop', render: r => !['CANCELLED','PENDING'].includes(r.status) && <div className="order-reference">
            <Link className="link-btn" to={`/shop/book?order=${r.id}`}>Book installation</Link>
            <Link className="link-btn" to={`/shop/book?trade=1&order=${r.id}`}>Book inspection</Link>
          </div> },
          { key: 'inv', label: 'e-Invoice', align: 'right', render: (r) => { const i = invoices.find((x) => x.order_id === r.id); return i ? <Link className="link-btn" to={`/shop/invoices/${i.id}`}>{i.invoice_no}</Link> : <span className="muted">—</span>; } },
          { key: 'actions', label: '', align: 'right', render: (r) => r.status === 'PENDING' ? <div className="order-reference"><button className="btn btn-sm" onClick={() => setPayId(r.id)}>Pay now</button><button className="link-btn danger" onClick={() => cancelPending(r)}>Cancel pending</button></div> : null },
        ]}
        rows={mine}
      />
    </Card>
  );
}
