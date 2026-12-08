import { useEffect, useState } from 'react';
import { useParams, useSearchParams, useLocation, Link } from 'react-router-dom';
import { useApi, rm } from '../../hooks/useApi.js';
import { Badge } from '../../components/ui.jsx';
import { api } from '../../api/client.js';

// MODULE 3 — single e-invoice. /admin/e-invoices/:id  or  /admin/e-invoices/new?order=1003 (just issued from POS)
export default function InvoiceViewPage() {
  const { id } = useParams();
  const [sp] = useSearchParams();
  const location = useLocation();
  const isCustomer = location.pathname.startsWith('/shop/');
  const [invoices, , invoicesLoading] = useApi('/e-invoices');
  const [orders, , ordersLoading] = useApi('/orders');
  const [items] = useApi('/order-items');
  const [products] = useApi('/products');
  const [newInvoice, setNewInvoice] = useState(null);
  const [invoiceError, setInvoiceError] = useState('');

  const isNew = id === 'new';
  const orderId = isNew ? Number(sp.get('order')) : invoices.find((i) => i.id === Number(id))?.order_id;
  const existing = invoices.find((i) => i.order_id === orderId);
  useEffect(() => {
    if (!isNew || !orderId || existing || newInvoice) return;
    api.post('/e-invoices', { order_id: orderId })
      .then(setNewInvoice)
      .catch((error) => setInvoiceError(error.message || 'Could not issue the invoice.'));
  }, [isNew, orderId, existing, newInvoice]);
  const order = orders.find((o) => o.id === orderId);
  const inv = isNew ? existing ?? newInvoice : invoices.find((i) => i.id === Number(id));
  const lines = items.filter((i) => i.order_id === orderId);

  if (!inv) return <p className="muted">{invoicesLoading || ordersLoading ? 'Loading invoice…' : invoiceError || 'Invoice not found for this account or order.'}</p>;
  return (
    <>
      <div className="toolbar" style={{ justifyContent: 'space-between' }}>
        <Link to={isCustomer ? '/shop/orders' : '/admin/e-invoices'} className="btn btn-ghost">{isCustomer ? '← My orders' : '← Register'}</Link>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-ghost" onClick={() => window.print()}>Print / PDF</button>
        </div>
      </div>
      {isNew && !order && !ordersLoading && <p className="badge badge-amber">The order details are unavailable. Return to Orders and open the invoice again.</p>}
      <div className="invoice">
        <div className="invoice-head">
          <div>
            <div className="brand" style={{ padding: 0 }}><span className="brand-mark">X1</span><div><strong>X-One Motorsport</strong><small className="muted">Melaka · TIN C00000000000 · SST No. —</small></div></div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <h2 style={{ fontSize: 18 }}>e-INVOICE</h2>
            <div className="mono">{inv.invoice_no}</div>
            <Badge tone={inv.status.startsWith('VOID') ? 'red' : 'green'}>{inv.status}</Badge>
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
              <tr key={l.id}><td>{products.find((p) => p.id === l.product_id)?.name}{Object.keys(l.selected_options ?? {}).length > 0 && <div className="muted">{Object.entries(l.selected_options).map(([key, value]) => `${key}: ${value}`).join(' · ')}</div>}</td><td style={{ textAlign: 'right' }}>{l.quantity}</td><td style={{ textAlign: 'right' }}>{rm(l.unit_price)}</td><td style={{ textAlign: 'right' }}>{rm(l.unit_price * l.quantity)}</td></tr>
            ))}
          </tbody>
        </table>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 16 }}>
          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            <div className="qr" title="MyInvois validation QR (placeholder)" />
            <small className="muted" style={{ maxWidth: 220 }}>Demo e-invoice record. This project does not submit invoices to live LHDN.</small>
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
