import { api } from '../../../api/client.js';
import { toast } from '../../../components/dialog.js';
import ReplacementDesk from '../../m5_analytics/ReplacementDesk.jsx';
import { Link } from 'react-router-dom';
import { Badge, Card, Table } from '../../../components/ui.jsx';
import { useApi } from '../../../hooks/useApi.js';

const formatDate = (value) => value ? new Intl.DateTimeFormat(undefined, { timeZone: 'Asia/Kuala_Lumpur', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(/(?:Z|[+-]\d{2}:\d{2})$/i.test(value) ? value : `${value.replace(' ', 'T')}+08:00`)) : '—';
const tone = (status) => ({ PENDING: 'amber', CONFIRMED: 'green', REJECTED: 'red', CANCELLED: 'grey', COMPLETED: 'blue' })[status] ?? 'grey';

export default function MyBookingsPage() {
  const [bookings, setBookings, loading] = useApi('/bookings');
  async function payDeposit(id) {
    try {
      const { booking } = await api.post('/bookings/' + id + '/simulate-deposit', {});
      setBookings(rows => rows.map(row => row.id === id ? booking : row));
      toast('Demo deposit paid');
    } catch { /* Shared API alert shows the reason. */ }
  }
  return <>
    <header className="page-header"><div><span className="module-tag">Customer account</span><h1>My bookings</h1><p className="muted">Track your booking requests and confirmed service times.</p></div><Link className="btn" to="/shop/book">Book a service</Link></header>
    <ReplacementDesk />
    <Card title="Booking history">
      {loading ? <p className="muted">Loading your bookings…</p> : <Table empty={<Link to="/shop/book">No bookings yet. Choose a service time →</Link>} columns={[
        { key: 'id', label: 'Reference', render: (row) => <span className="mono">BK-{row.id}</span> },
        { key: 'requested_at', label: 'Preferred time', render: (row) => formatDate(row.requested_at) },
        { key: 'scheduled_at', label: 'Confirmed time', render: (row) => row.scheduled_at ? <strong>{formatDate(row.scheduled_at)}</strong> : <span className="muted">{row.status === 'PENDING' ? 'Awaiting staff' : '—'}</span> },
        { key: 'service_type', label: 'Service', render: (row) => <>{row.service_type}<small className="muted" style={{ display: 'block' }}>{row.bike_model}{row.bike_year ? ` · ${row.bike_year}` : ''}</small></> },
        { key: 'deposit_status', label: 'Deposit', render: (row) => row.status === 'PENDING' && row.deposit_status === 'DUE'
          ? <button className="btn btn-sm" onClick={() => payDeposit(row.id)}>Pay RM10 deposit (demo)</button>
          : row.deposit_status === 'NOT_REQUIRED' && Number(row.deposit_amount) > 0 ? 'No payment due'
          : Number(row.deposit_amount) > 0 ? `RM ${Number(row.deposit_amount).toFixed(2)} · ${row.deposit_status.replaceAll('_', ' ')}` : 'Free installation' },
        { key: 'status', label: 'Status', render: (row) => <Badge tone={tone(row.status)}>{row.status}</Badge> },
      ]} rows={[...bookings].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))} />}
    </Card>
  </>;
}
