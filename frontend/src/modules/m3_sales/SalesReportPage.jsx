import { useState } from 'react';
import { PageHeader, StatCard, Card, BarList, Table } from '../../components/ui.jsx';
import { useApi, rm } from '../../hooks/useApi.js';

// MODULE 3 — Daily / Monthly Sales Revenue report (the "calculation" part of Module 3).
export default function SalesReportPage() {
  const [orders] = useApi('/orders');
  const [items] = useApi('/order-items');
  const [products] = useApi('/products');
  const [period, setPeriod] = useState('daily');

  const valid = orders.filter((o) => ['PAID', 'PROCESSING', 'READY_FOR_PICKUP', 'SHIPPED', 'DELIVERED', 'COMPLETED'].includes(o.status));
  const validIds = new Set(valid.map((o) => o.id));
  const lines = items.filter((i) => validIds.has(i.order_id));
  const revenue = valid.reduce((s, order) => s + Number(order.total_amount), 0);
  const cost = lines.reduce((s, i) => s + i.unit_cost * i.quantity, 0);
  const profit = revenue - cost;

  const keyOf = (d) => (period === 'daily' ? d.slice(0, 10) : d.slice(0, 7));
  const byPeriod = Object.entries(valid.reduce((m, o) => ({ ...m, [keyOf(o.created_at)]: (m[keyOf(o.created_at)] ?? 0) + o.total_amount }), {}))
    .map(([label, value]) => ({ label, value }));
  const byChannel = ['POS', 'ONLINE'].map((c) => ({ label: c, value: valid.filter((o) => o.order_type === c).reduce((s, o) => s + o.total_amount, 0) }));
  const byPay = Object.entries(valid.reduce((m, o) => ({ ...m, [o.payment_method]: (m[o.payment_method] ?? 0) + o.total_amount }), {})).map(([label, value]) => ({ label, value }));
  const top = products.map((p) => {
    const l = lines.filter((i) => i.product_id === p.id);
    return { ...p, sold: l.reduce((s, i) => s + i.quantity, 0), rev: l.reduce((s, i) => s + i.quantity * i.unit_price, 0) };
  }).filter((p) => p.sold).sort((a, b) => b.rev - a.rev);

  return (
    <>
      <PageHeader module="Module 3" title="Sales Revenue Report" subtitle="Revenue, gross profit and margin from orders × order_items"
        actions={<>
          <select value={period} onChange={(e) => setPeriod(e.target.value)} style={{ width: 'auto' }}><option value="daily">Daily</option><option value="monthly">Monthly</option></select>
          <button className="btn btn-ghost" onClick={() => window.print()}>Export</button>
        </>} />
      <div className="grid grid-4 mb">
        <StatCard label="Revenue" value={rm(revenue)} tone="accent" />
        <StatCard label="Cost of goods" value={rm(cost)} />
        <StatCard label="Gross profit" value={rm(profit)} tone="green" />
        <StatCard label="Margin" value={`${revenue ? ((profit / revenue) * 100).toFixed(1) : 0}%`} hint={`${valid.length} valid orders`} tone="blue" />
      </div>
      <div className="grid grid-2 mb">
        <Card title={period === 'daily' ? 'Revenue by day' : 'Revenue by month'}><BarList data={byPeriod} format={rm} /></Card>
        <div className="grid">
          <Card title="By channel"><BarList data={byChannel} format={rm} tone="blue" /></Card>
          <Card title="By payment method"><BarList data={byPay} format={rm} tone="green" /></Card>
        </div>
      </div>
      <Card title="Top-selling parts">
        <Table
          columns={[
            { key: 'name', label: 'Part' },
            { key: 'sold', label: 'Units sold', align: 'right' },
            { key: 'rev', label: 'Revenue', align: 'right', render: (r) => rm(r.rev) },
          ]}
          rows={top}
        />
      </Card>
    </>
  );
}
