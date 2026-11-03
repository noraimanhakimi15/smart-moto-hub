import { useState } from 'react';
import { PageHeader, StatCard, Card, BarList, Table, Badge } from '../../components/ui.jsx';
import { useApi, rm } from '../../hooks/useApi.js';

// MODULE 5 — Green Analytics & AI Finance Insights (Koh Hau Rui)
// All numbers are calculated by our own code; Gemini only writes the narrative (see proposal section E).
export default function GreenDashboardPage() {
  const [batches] = useApi('/batch-orders');
  const [tradeIns] = useApi('/trade-ins');
  const [factors, setFactors] = useApi('/emission-factors');
  const [invoices] = useApi('/e-invoices');
  const [orders] = useApi('/orders');
  const [insightOpen, setInsightOpen] = useState(true);

  const tripFactor = factors.find((f) => f.id === 1)?.value ?? 0;
  const paperFactor = factors.find((f) => f.id === 2)?.value ?? 0;
  const tripsSaved = batches.filter((b) => b.status === 'APPROVED').reduce((s, b) => s + (b.separate_trips - b.batched_trips), 0);
  const co2Trips = tripsSaved * tripFactor;
  const metalKg = tradeIns.reduce((s, t) => s + t.weight_kg, 0);
  const paperG = invoices.length * paperFactor;
  const deliveryCostSaved = tripsSaved * 25; // RM per trip — editable assumption

  // Simple 3-period moving-average forecast (replace with real monthly data from Flask)
  const monthly = [
    { label: 'Jul', value: 8200 }, { label: 'Aug', value: 9100 }, { label: 'Sep', value: 8700 }, { label: 'Oct', value: 9900 },
  ];
  const forecast = Math.round(monthly.slice(-3).reduce((s, m) => s + m.value, 0) / 3);
  const series = [...monthly, { label: 'Nov (f)', value: forecast, f: true }];
  const max = Math.max(...series.map((s) => s.value));
  const online = orders.filter((o) => o.order_type === 'ONLINE' && o.status !== 'CANCELLED').length;

  return (
    <>
      <PageHeader module="Module 5" title="Green Analytics & Finance Insights" subtitle="ESG figures and cash-flow trends for the owner"
        actions={<button className="btn btn-ghost" onClick={() => window.print()}>Export ESG report</button>} />
      <div className="grid grid-4 mb">
        <StatCard label="CO₂e avoided (delivery)" value={`${co2Trips.toFixed(1)} kg`} hint={`${tripsSaved} trip${tripsSaved === 1 ? "" : "s"} saved`} tone="green" />
        <StatCard label="Delivery cost saved" value={rm(deliveryCostSaved)} hint="RM25 / trip (editable)" tone="green" />
        <StatCard label="Metal recycled" value={`${metalKg.toFixed(1)} kg`} hint={`${tradeIns.length} trade-ins`} tone="blue" />
        <StatCard label="Paper saved" value={`${paperG.toFixed(1)} g`} hint={`${invoices.length} e-invoices`} tone="accent" />
      </div>

      <div className="grid grid-2-1 mb">
        <Card title="Monthly revenue & forecast" actions={<Badge tone="grey">3-month moving average</Badge>}>
          <div className="vbars">
            {series.map((s) => (
              <div key={s.label} className="vbar">
                <span style={{ color: 'var(--ink)', fontWeight: 650 }}>{(s.value / 1000).toFixed(1)}k</span>
                <div className={`vbar-fill ${s.f ? 'forecast' : ''}`} style={{ height: `${(s.value / max) * 100}%` }} />
                <span>{s.label}</span>
              </div>
            ))}
          </div>
        </Card>
        {insightOpen && (
          <div className="insight">
            <div className="insight-head"><strong>✨ AI insight · October</strong><Badge tone="green">Gemini</Badge></div>
            <p>Revenue rose about <strong>14%</strong> from September, driven by exhaust and sprocket sales. Online orders ({online}) are now a meaningful share — FPX is working.</p>
            <p>November is forecast at around <strong>{rm(forecast)}</strong>. Chain 428H and front tyres are below re-order level; batching them into one Sinar order saves a delivery trip.</p>
            <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
              <button className="btn btn-sm btn-green">Keep</button>
              <button className="btn btn-sm btn-ghost">Edit</button>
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
        <Card title="Emission factors (editable, cite source)">
          <Table
            columns={[
              { key: 'name', label: 'Factor' },
              { key: 'value', label: 'Value', align: 'right', render: (r) => <input type="number" step="0.1" value={r.value} style={{ width: 80, textAlign: 'right' }} onChange={(e) => setFactors(factors.map((f) => (f.id === r.id ? { ...f, value: Number(e.target.value) } : f)))} /> },
              { key: 'unit', label: 'Unit', render: (r) => <span className="muted">{r.unit}</span> },
            ]}
            rows={factors}
          />
        </Card>
      </div>
    </>
  );
}
