import { useParams, useSearchParams, Link } from 'react-router-dom';
import { useApi, rm } from '../../hooks/useApi.js';
import { Badge } from '../../components/ui.jsx';

// MODULE 3 — single e-invoice. /admin/e-invoices/:id  or  /admin/e-invoices/new?order=1003 (just issued from POS)
export default function InvoiceViewPage() {
  const { id } = useParams();
  const [sp] = useSearchParams();
  const [invoices] = useApi('/e-invoices');
  const [orders] = useApi('/orders');
  const [items] = useApi('/order-items');
  const [products] = useApi('/products');

  const isNew = id === 'new';
  const orderId = isNew ? Number(sp.get('order')) : invoices.find((i) => i.id === Number(id))?.order_id;
  const order = orders.find((o) => o.id === orderId);
  const inv = isNew
    ? { invoice_no: 'INV-2026-XXXX', buyer_name: 'General Public', buyer_tin: 'EI00000000010', status: 'DRAFT (sandbox)', issued_at: new Date().toLocaleString('en-MY'), total_incl_tax: order?.total_amount ?? 0, tax_amount: 0 }
    : invoices.find((i) => i.id === Number(id));
  const lines = items.filter((i) => i.order_id === orderId);

  if (!inv) return <p className="muted">Loading…</p>;
  return (
    <>
      <div className="toolbar" style={{ justifyContent: 'space-between' }}>
        <Link to="/admin/e-invoices" className="btn btn-ghost">← Register</Link>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-ghost" onClick={() => window.print()}>Print / PDF</button>
          <button className="btn">Email to customer</button>
        </div>
      </div>
      {isNew && !order && <p className="badge badge-amber">New POS order (mock mode) — line items will load from Flask once connected.</p>}
      <div className="invoice">
        <div className="invoice-head">
          <div>
            <div className="brand" style={{ padding: 0 }}><span className="brand-mark">X1</span><div><strong>X-One Motorsport</strong><small className="muted">Melaka · TIN C00000000000 · SST No. —</small></div></div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <h2 style={{ fontSize: 18 }}>e-INVOICE</h2>
            <div className="mono">{inv.invoice_no}</div>
            <Badge tone={isNew ? 'amber' : 'green'}>{inv.status}</Badge>
          </div>
        </div>
        <dl className="invoice-meta">
          <div><dt>Buyer</dt><dd>{inv.buyer_name}</dd><dt>Buyer TIN</dt><dd className="mono">{inv.buyer_tin}</dd></div>
          <div><dt>Issued</dt><dd>{inv.issued_at}</dd><dt>Order / Payment</dt><dd className="mono">ORD-{orderId} · {order?.payment_method ?? '-'}</dd></div>
        </dl>
        <table>
          <thead><tr><th>Description</th><th style={{ textAlign: 'right' }}>Qty</th><th style={{ textAlign: 'right' }}>Unit price</th><th style={{ textAlign: 'right' }}>Amount</th></tr></thead>
          <tbody>
            {lines.map((l) => (
              <tr key={l.id}><td>{products.find((p) => p.id === l.product_id)?.name}</td><td style={{ textAlign: 'right' }}>{l.quantity}</td><td style={{ textAlign: 'right' }}>{rm(l.unit_price)}</td><td style={{ textAlign: 'right' }}>{rm(l.unit_price * l.quantity)}</td></tr>
            ))}
          </tbody>
        </table>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 16 }}>
          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            <div className="qr" title="MyInvois validation QR (placeholder)" />
            <small className="muted" style={{ maxWidth: 220 }}>Validation QR from MyInvois sandbox. Live LHDN submission is out of scope.</small>
          </div>
          <div className="totals" style={{ minWidth: 240 }}>
            <div><span className="muted">Total excl. tax</span><span>{rm(inv.total_incl_tax - inv.tax_amount)}</span></div>
            <div><span className="muted">Tax</span><span>{rm(inv.tax_amount)}</span></div>
            <div className="grand"><span>Total</span><span>{rm(inv.total_incl_tax)}</span></div>
          </div>
        </div>
      </div>
    </>
  );
}
