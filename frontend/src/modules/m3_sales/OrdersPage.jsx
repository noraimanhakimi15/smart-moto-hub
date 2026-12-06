import { useState } from 'react';
import { Link } from 'react-router-dom';
import { PageHeader, Table, Badge, Modal } from '../../components/ui.jsx';
import { StatusBadge } from '../../pages/DashboardPage.jsx';
import { useApi, rm } from '../../hooks/useApi.js';
import { api } from '../../api/client.js';

// MODULE 3 — Orders list (POS + online). Update status / void (CANCELLED) here.
export default function OrdersPage() {
  const [orders, setOrders] = useApi('/orders');
  const [items] = useApi('/order-items');
  const [products] = useApi('/products');
  const [users] = useApi('/users');
  const [invoices] = useApi('/e-invoices');
  const [type, setType] = useState('');
  const [status, setStatus] = useState('');
  const [view, setView] = useState(null);

  const uName = (id) => users.find((u) => u.id === id)?.full_name;
  const rows = orders.filter((o) => (!type || o.order_type === type) && (!status || o.status === status));
  const setOrderStatus = async (o, s) => {
    const saved = await api.put(`/orders/${o.id}`, { status: s });
    setOrders(orders.map((x) => (x.id === saved.id ? saved : x)));
    setView(saved);
  };

  return (
    <>
      <PageHeader module="Module 3" title="Orders" subtitle="POS and online orders in one place" actions={<Link to="/admin/pos" className="btn">+ New POS sale</Link>} />
      <div className="toolbar">
        <select value={type} onChange={(e) => setType(e.target.value)}><option value="">All channels</option><option>POS</option><option>ONLINE</option></select>
        <select value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All statuses</option>{['PENDING', 'PAID', 'COMPLETED', 'CANCELLED'].map((s) => <option key={s}>{s}</option>)}</select>
      </div>
      <Table
        columns={[
          { key: 'id', label: 'Order', render: (r) => <span className="mono">ORD-{r.id}</span> },
          { key: 'created_at', label: 'Date', render: (r) => <span className="muted">{r.created_at}</span> },
          { key: 'order_type', label: 'Channel', render: (r) => <Badge tone={r.order_type === 'POS' ? 'grey' : 'blue'}>{r.order_type}</Badge> },
          { key: 'who', label: 'Customer / Staff', render: (r) => r.customer_id ? uName(r.customer_id) : <span className="muted">Walk-in · {uName(r.staff_id)}</span> },
          { key: 'payment_method', label: 'Payment', render: (r) => <span className="mono">{r.payment_method}</span> },
          { key: 'status', label: 'Status', render: (r) => <StatusBadge s={r.status} /> },
          { key: 'total_amount', label: 'Total', align: 'right', render: (r) => <strong>{rm(r.total_amount)}</strong> },
          { key: 'a', label: '', align: 'right', render: (r) => <button className="link-btn" onClick={() => setView(r)}>View</button> },
        ]}
        rows={[...rows].reverse()}
      />

      <Modal open={!!view} title={view ? `ORD-${view.id}` : ''} onClose={() => setView(null)}
        footer={view && <>
          {view.status === 'PAID' && <button className="btn btn-ghost" onClick={() => setOrderStatus(view, 'COMPLETED')}>Mark completed</button>}
          {view.status !== 'CANCELLED' && <button className="btn btn-danger" onClick={() => setOrderStatus(view, 'CANCELLED')}>Void order</button>}
          {invoices.find((i) => i.order_id === view.id)
            ? <Link className="btn" to={`/admin/e-invoices/${invoices.find((i) => i.order_id === view.id).id}`}>View e-invoice</Link>
            : ['PAID', 'COMPLETED'].includes(view.status) && <Link className="btn" to={`/admin/e-invoices/new?order=${view.id}`}>Issue e-invoice</Link>}
        </>}>
        {view && (
          <>
            <p className="muted" style={{ marginTop: 0 }}>{view.created_at} · {view.order_type} · {view.payment_method} · <StatusBadge s={view.status} /></p>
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
