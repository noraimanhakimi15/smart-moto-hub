import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Card, Table } from '../../../components/ui.jsx';
import { rm, useApi } from '../../../hooks/useApi.js';
import { completeSandboxPayment } from '../../../api/client.js';

const formatDate = (value) => value ? new Intl.DateTimeFormat(undefined, { timeZone: 'Asia/Kuala_Lumpur', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(/(?:Z|[+-]\d{2}:\d{2})$/i.test(value) ? value : `${value.replace(' ', 'T')}+08:00`)) : '—';
const tone = (status) => ({ PENDING: 'amber', CONFIRMED: 'green', REJECTED: 'red', CANCELLED: 'grey', COMPLETED: 'blue' })[status] ?? 'grey';

export default function MyBookingsPage() {
  const [bookings, setBookings, loading] = useApi('/bookings');
  const [payingBookingId, setPayingBookingId] = useState(null);
  const [error, setError] = useState('');
  const payDeposit = async (booking) => {
    setError('');
    setPayingBookingId(booking.id);
    try {
      const result = await completeSandboxPayment('BOOKING_DEPOSIT', booking.id);
      setBookings((current) => current.map((row) => (row.id === result.booking.id ? result.booking : row)));
    } catch (cause) {
      setError(cause.message || 'Could not complete the booking deposit payment.');
    } finally {
      setPayingBookingId(null);
    }
  };
  return <>
    <header className="page-header"><div><span className="page-eyebrow">Customer account</span><h1>My bookings</h1><p className="muted">Track your booking requests and confirmed service times.</p></div><Link className="btn" to="/shop/book">Book a service</Link></header>
    <Card title="Booking history">
      <p className="muted">Consultation deposits use the FPX sandbox. No real funds are charged.</p>
      {error && <p className="booking-error" role="alert">{error}</p>}
      {loading ? <p className="muted">Loading your bookings…</p> : <Table empty="You haven’t made a booking yet." columns={[
        { key: 'id', label: 'Reference', render: (row) => <span className="mono">BK-{row.id}</span> },
        { key: 'requested_at', label: 'Preferred time', render: (row) => formatDate(row.requested_at) },
        { key: 'scheduled_at', label: 'Confirmed time', render: (row) => row.scheduled_at ? <strong>{formatDate(row.scheduled_at)}</strong> : <span className="muted">Awaiting staff</span> },
        { key: 'service_type', label: 'Service', render: (row) => <>{row.service_type}<small className="muted" style={{ display: 'block' }}>{row.bike_model}{row.bike_year ? ` · ${row.bike_year}` : ''}</small></> },
        { key: 'deposit_status', label: 'Deposit', render: (row) => Number(row.deposit_amount) > 0 ? `RM ${Number(row.deposit_amount).toFixed(2)} · ${row.deposit_status}` : 'Free installation' },
        { key: 'status', label: 'Status', render: (row) => <Badge tone={tone(row.status)}>{row.status}</Badge> },
        { key: 'payment', label: '', align: 'right', render: (row) => row.status === 'PENDING' && Number(row.deposit_amount) > 0 && row.deposit_status === 'DUE' ? <button className="link-btn" disabled={payingBookingId === row.id} onClick={() => payDeposit(row)}>{payingBookingId === row.id ? 'Processing…' : `Pay ${rm(row.deposit_amount)} deposit`}</button> : null },
      ]} rows={[...bookings].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))} />}
    </Card>
  </>;
}
