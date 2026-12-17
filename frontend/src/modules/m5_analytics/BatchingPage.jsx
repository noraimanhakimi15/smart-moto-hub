import { PageHeader, Badge, Card } from '../../components/ui.jsx';
import { toast } from '../../components/dialog.js';
import { useApi, rm } from '../../hooks/useApi.js';
import { api } from '../../api/client.js';

// MODULE 5 — Smart supplier batching. Groups low-stock parts by supplier into one order.
// Owner approves each batch (proposal section E).
export default function BatchingPage() {
  const [batches, setBatches] = useApi('/batch-orders');
  const [suppliers] = useApi('/suppliers');
  const [products] = useApi('/products');
  const [factors] = useApi('/emission-factors');
  const tripFactor = factors.find((f) => f.id === 1)?.value ?? 0;

  const sName = (id) => suppliers.find((s) => s.id === id)?.name;
  const setStatus = async (b, status) => {
    const saved = await api.put(`/batch-orders/${b.id}`, { status });
    setBatches(batches.map((row) => (row.id === saved.id ? saved : row)));
    toast(`Batch ${saved.status.toLowerCase()}`);
  };
  const suggest = async () => {
    const created = await api.post('/batch-orders/suggest', {});
    setBatches([...batches, ...created]);
    toast(created.length ? `${created.length} new batch suggestion${created.length === 1 ? '' : 's'}` : 'No new suggestions. Low stock is already in a batch.');
  };

  // Suggest new batches from current low stock (what Flask would compute)
  const low = products.filter((p) => p.is_active && p.supplier_id && p.stock_qty <= p.reorder_level);
  const grouped = Object.values(low.reduce((m, p) => ({ ...m, [p.supplier_id]: [...(m[p.supplier_id] ?? []), p] }), {}));

  return (
    <>
      <PageHeader module="Module 5" title="Supplier Batching" subtitle="Combine re-orders per supplier: fewer trips, less fuel, less CO₂e" actions={<button className="btn" onClick={suggest}>Generate suggestions</button>} />
      <Card title="Low-stock parts grouped by supplier" className="mb">
        <div className="grid grid-3">
          {!grouped.length && <p className="muted">No parts are low on stock.</p>}
          {grouped.map((ps) => (
            <div key={ps[0].supplier_id} className="batch-card">
              <strong>{sName(ps[0].supplier_id)}</strong>
              {ps.map((p) => <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}><span>{p.name}</span><Badge tone={p.stock_qty ? 'amber' : 'red'}>{p.stock_qty}/{p.reorder_level}</Badge></div>)}
              <div className="batch-compare"><span>{ps.length} trip{ps.length === 1 ? '' : 's'}</span><span className="arrow">→</span><strong>1 trip</strong><Badge tone="green">−{((ps.length - 1) * tripFactor).toFixed(1)} kg CO₂e</Badge></div>
            </div>
          ))}
        </div>
      </Card>

      <Card title="Batch orders">
        <div className="grid grid-2">
          {!batches.length && <p className="muted">No batches yet. Generate suggestions to start.</p>}
          {batches.map((b) => {
            const ps = products.filter((p) => b.product_ids.includes(p.id));
            const est = ps.reduce((s, p) => s + p.cost_price * Math.max(p.reorder_level * 2 - p.stock_qty, 0), 0);
            return (
              <div key={b.id} className="batch-card">
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <strong>BATCH-{String(b.id).padStart(3, '0')} · {sName(b.supplier_id)}</strong>
                  <Badge tone={{ SUGGESTED: 'amber', APPROVED: 'green', REJECTED: 'red' }[b.status]}>{b.status}</Badge>
                </div>
                <span className="muted" style={{ fontSize: 13 }}>{ps.map((p) => p.name).join(' · ')}</span>
                <div className="batch-compare">
                  <span>{b.separate_trips} trips</span><span className="arrow">→</span><strong>{b.batched_trips} trip</strong>
                  <span className="muted">· est. {rm(est)}</span>
                </div>
                {b.status === 'SUGGESTED' && (
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button className="btn btn-sm btn-green" onClick={() => setStatus(b, 'APPROVED')}>Approve</button>
                    <button className="btn btn-sm btn-ghost" onClick={() => setStatus(b, 'REJECTED')}>Reject</button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </Card>
    </>
  );
}
