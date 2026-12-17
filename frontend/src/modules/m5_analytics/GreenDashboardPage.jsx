import { useState } from 'react';
import { PageHeader, StatCard, Card, BarList, Table, Badge } from '../../components/ui.jsx';
import { useApi, rm } from '../../hooks/useApi.js';
import { api } from '../../api/client.js';
import { useAuth, ROLE } from '../../context/auth.js';

// MODULE 5 — Green Analytics & AI Finance Insights (Koh Hau Rui)
// Finance and ESG values are calculated from database records and editable assumptions.
export default function GreenDashboardPage() {
  const { user } = useAuth();
  const readOnly = user?.role_id === ROLE.BOSS;
  const [batches] = useApi('/batch-orders');
  const [tradeIns] = useApi('/trade-ins');
  const [factors, setFactors] = useApi('/emission-factors');
  const [orders] = useApi('/orders');
  const [analytics] = useApi('/analytics/summary');
  const [insightOpen, setInsightOpen] = useState(true);

  const tripFactor = factors.find((f) => f.id === 1)?.value ?? 0;
  const paperFactor = factors.find((f) => f.id === 2)?.value ?? 0;
  const deliveryCostFactor = factors.find((f) => f.id === 3)?.value ?? 0;
  const tripsSaved = batches.filter((b) => b.status === 'APPROVED').reduce((s, b) => s + (b.separate_trips - b.batched_trips), 0);
  const co2Trips = tripsSaved * tripFactor;
  const recycled = tradeIns.filter((t) => t.status === 'RECYCLED'); // same rule as /analytics/summary
  const metalKg = recycled.reduce((s, t) => s + Number(t.weight_kg), 0);
  const receipts = orders.filter(order => !['CANCELLED', 'PENDING'].includes(order.status));
  const paperG = receipts.length * paperFactor;
  const deliveryCostSaved = tripsSaved * deliveryCostFactor;

  const monthly = (analytics.revenue_by_month ?? []).slice(-4).map((item) => ({
    label: new Date(`${item.month}-01T00:00:00`).toLocaleDateString('en-MY', { month: 'short' }),
    value: Number(item.revenue),
  }));
  const forecast = Number(analytics.moving_average_forecast ?? 0);
  const series = [...monthly, ...(monthly.length ? [{ label: 'Forecast', value: forecast, f: true }] : [])];
  const max = Math.max(1, ...series.map((s) => s.value));
  const online = orders.filter((o) => o.order_type === 'ONLINE' && ['PAID', 'PROCESSING', 'READY_FOR_PICKUP', 'SHIPPED', 'DELIVERED', 'COMPLETED'].includes(o.status)).length;

  return (
    <>
      <PageHeader module="Module 5" title="Green Analytics & Finance Insights" subtitle="ESG figures and cash-flow trends for the owner"
        actions={<button className="btn btn-ghost" onClick={() => window.print()}>Export ESG report</button>} />
      <div className="grid grid-4 mb">
        <StatCard label="CO₂e avoided (delivery)" value={`${co2Trips.toFixed(1)} kg`} hint={`${tripsSaved} trip${tripsSaved === 1 ? "" : "s"} saved`} tone="green" />
        <StatCard label="Delivery cost saved" value={rm(deliveryCostSaved)} hint={`${rm(deliveryCostFactor)} / trip assumption`} tone="green" />
        <StatCard label="Metal recycled" value={`${metalKg.toFixed(1)} kg`} hint={`${recycled.length} recycled trade-in${recycled.length === 1 ? '' : 's'}`} tone="blue" />
        <StatCard label="Paper saved" value={`${paperG.toFixed(1)} g`} hint={`${receipts.length} paid receipts`} tone="accent" />
      </div>

      <div className="grid grid-2-1 mb">
        <Card title="Monthly revenue & forecast" actions={<Badge tone="grey">3-month moving average</Badge>}>
          {series.length ? <div className="vbars">
              {series.map((s) => (
                <div key={s.label} className="vbar">
                  <span style={{ color: 'var(--ink)', fontWeight: 650 }}>{(s.value / 1000).toFixed(1)}k</span>
                  <div className={`vbar-fill ${s.f ? 'forecast' : ''}`} style={{ height: `${(s.value / max) * 76}%` }} />
                  <span>{s.label}</span>
                </div>
              ))}
            </div> : <p className="muted">No completed sales are recorded yet.</p>}
        </Card>
        {insightOpen && (
          <div className="insight">
            <div className="insight-head"><strong>Finance insight</strong><Badge tone="blue">Calculated from orders</Badge></div>
            <p>{analytics.insight_text || 'Sales insights will appear when the database has order history.'}</p>
            <p>{online} online orders are recorded. Revenue includes paid orders while they are processing, shipping, delivered or completed.</p>
            <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
              <button className="btn btn-sm btn-ghost" onClick={() => setInsightOpen(false)}>Dismiss</button>
            </div>
          </div>
        )}
      </div>

      <div className="grid grid-2">
        <Card title="Where the savings come from">
          <BarList tone="green" format={(v) => `${v.toFixed(1)} kg`} data={[
            { label: 'Batched deliveries', value: co2Trips },
            { label: 'Metal recycled', value: metalKg },
            { label: 'Paperless receipts', value: paperG / 1000 },
          ]} />
        </Card>
        <Card title={readOnly ? 'Emission factors' : 'Emission factors (editable, cite source)'}>
          <Table
            columns={[
              { key: 'name', label: 'Factor' },
              { key: 'value', label: 'Value', align: 'right', render: (r) => <input type="number" step="0.1" value={r.value} disabled={readOnly} aria-label={r.name} onFocus={(e) => { e.target.dataset.before = e.target.value; }} style={{ width: 80, textAlign: 'right' }} onChange={(e) => setFactors(factors.map((f) => (f.id === r.id ? { ...f, value: Number(e.target.value) } : f)))} onBlur={async (e) => { if (readOnly || e.target.value === e.target.dataset.before) return; const saved = await api.put(`/emission-factors/${r.id}`, { value: Number(e.target.value) }); setFactors(factors.map((f) => (f.id === saved.id ? saved : f))); }} /> },
              { key: 'unit', label: 'Unit', render: (r) => <span className="muted">{r.unit}</span> },
            ]}
            rows={factors}
          />
        </Card>
      </div>
    </>
  );
}
