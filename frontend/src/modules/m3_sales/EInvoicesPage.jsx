import { Link } from 'react-router-dom';
import { PageHeader, Table, Badge, StatCard } from '../../components/ui.jsx';
import { useApi, rm } from '../../hooks/useApi.js';

// MODULE 3 — e-Invoice register (report). Fields aligned with LHDN MyInvois; sandbox only.
// Needs an `e_invoices` table in the ERD.
export default function EInvoicesPage() {
  const [invoices] = useApi('/e-invoices');
  const validInvoices = invoices.filter((invoice) => !invoice.status?.startsWith('VOID'));
  const total = validInvoices.reduce((s, i) => s + i.total_incl_tax, 0);
  return (
    <>
      <PageHeader module="Module 3" title="e-Invoice Register" subtitle="MyInvois-aligned e-invoices (sandbox — not submitted to LHDN)" actions={<button className="btn btn-ghost" onClick={() => window.print()}>Export</button>} />
      <div className="grid grid-3 mb">
        <StatCard label="Valid demo invoices" value={validInvoices.length} tone="accent" />
        <StatCard label="Total invoiced" value={rm(total)} tone="blue" />
        <StatCard label="Paper receipts avoided" value={invoices.length} hint="feeds Module 5 green report" tone="green" />
      </div>
      <Table
        columns={[
          { key: 'invoice_no', label: 'Invoice no.', render: (r) => <span className="mono">{r.invoice_no}</span> },
          { key: 'order_id', label: 'Order', render: (r) => <span className="mono">ORD-{r.order_id}</span> },
          { key: 'buyer_name', label: 'Buyer' },
          { key: 'buyer_tin', label: 'Buyer TIN', render: (r) => <span className="mono">{r.buyer_tin}</span> },
          { key: 'issued_at', label: 'Issued', render: (r) => <span className="muted">{r.issued_at}</span> },
          { key: 'status', label: 'Status', render: (r) => <Badge tone="green">{r.status}</Badge> },
          { key: 'total_incl_tax', label: 'Total', align: 'right', render: (r) => <strong>{rm(r.total_incl_tax)}</strong> },
          { key: 'a', label: '', align: 'right', render: (r) => <Link className="link-btn" to={`/admin/e-invoices/${r.id}`}>Open</Link> },
        ]}
        rows={[...invoices].reverse()}
      />
    </>
  );
}
