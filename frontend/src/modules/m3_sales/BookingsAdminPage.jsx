import { Link } from 'react-router-dom';
import { ROLE, useAuth } from '../../context/auth.js';
import { useEffect, useMemo, useState } from 'react';
import { api } from '../../api/client.js';
import { Badge, PageHeader, Table } from '../../components/ui.jsx';
import { ask, toast } from '../../components/dialog.js';
import { useApi } from '../../hooks/useApi.js';

const HOURS = [10, 11, 12, 13, 14, 15, 16, 17];
const pad = (value) => String(value).padStart(2, '0');
const dateKey = (date) => `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
const wallTime = (value) => String(value ?? '').replace('T', ' ');
const datePart = (value) => wallTime(value).slice(0, 10);
const hourPart = (value) => Number(wallTime(value).slice(11, 13));
const formatDate = (date) => new Intl.DateTimeFormat(undefined, { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' }).format(date);
const formatTime = (value) => value ? new Intl.DateTimeFormat(undefined, { timeZone: 'Asia/Kuala_Lumpur', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(/(?:Z|[+-]\d{2}:\d{2})$/i.test(value) ? value : `${wallTime(value)}+08:00`)) : '—';

export default function BookingsAdminPage() {
  const { user } = useAuth();
  const [bookings, setBookings, loading] = useApi('/bookings');
  const [durations, setDurations] = useState({});
  const [actionError, setActionError] = useState('');
  const [weekOffset, setWeekOffset] = useState(0);
  const today = useMemo(() => {
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kuala_Lumpur', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date()).map((part) => [part.type, part.value]));
    return new Date(Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day)));
  }, []);
  const dates = useMemo(() => Array.from({ length: 7 }, (_, index) => {
    const date = new Date(today);
    date.setUTCDate(today.getUTCDate() + weekOffset * 7 + index);
    return date;
  }), [today, weekOffset]);
  const confirmed = bookings.filter((row) => row.status === 'CONFIRMED' && row.scheduled_at);
  const pending = bookings.filter((row) => row.status === 'PENDING');

  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  const due = confirmed.filter(row => row.staff_id === user.id && row.service_type !== 'Trade-in inspection'
    && Date.parse(wallTime(row.scheduled_at).replace(' ', 'T') + '+08:00') <= now);
  const refunds = user.role_id === ROLE.MANAGER ? bookings.filter(row => row.deposit_status === 'REFUND_PENDING') : [];

  async function finish(row, refund) {
    const title = refund ? 'Record demo refund' : 'Mark service complete';
    if (!await ask({ title: title + ' for BK-' + row.id + '?', confirm: title,
      message: refund ? 'This records the deposit refund without moving money.' : 'Confirm the workshop has finished this job.' })) return;
    try {
      const saved = await api.post('/bookings/' + row.id + (refund ? '/simulate-refund' : '/complete'), {});
      setBookings(list => list.map(b => b.id === row.id ? saved : b));
      toast(refund ? 'Demo refund recorded' : 'Service completed');
    } catch (err) { setActionError(err.message); }
  }

  const decide = async (booking, status) => {
    setActionError('');
    if (status === 'REJECTED' && !await ask({ title: `Reject BK-${booking.id}?`, message: `${booking.customer_name} will be told the shop cannot take this booking.`, confirm: 'Reject booking', danger: true })) return;
    try {
      const saved = await api.put(`/bookings/${booking.id}/decision`, { status, scheduled_at: booking.requested_at, duration_minutes: Number(durations[booking.id] ?? 60) });
      setBookings((current) => current.map((row) => row.id === saved.id ? saved : row));
      toast(`BK-${saved.id} ${saved.status.toLowerCase()}`);
    } catch (err) {
      setActionError(err.message || 'Could not update the booking.');
    }
  };

  return <>
    <PageHeader module="Module 3" title="Service bookings" subtitle="Review requests and manage your appointment timetable" />
    <section className="card mb">
      <div className="card-head"><div><h2>{user.role_id === ROLE.STAFF ? 'My service timetable' : 'Workshop timetable'}</h2><p className="muted">Confirmed appointments are assigned to the staff member who accepts them.</p></div><div className="booking-week-actions"><button className="btn btn-ghost btn-sm" disabled={weekOffset === 0} onClick={() => setWeekOffset((offset) => Math.max(0, offset - 1))}>Previous week</button>
        <label>Choose another week <input type="date" min={dateKey(today)} value={dateKey(dates[0])}
          max={dateKey(new Date(today.getTime() + 90 * 86400000))}
          onChange={event => {
            if (event.target.value && event.target.validity.valid) {
              setWeekOffset(Math.floor((event.target.valueAsNumber - today.getTime()) / 604800000));
            }
          }} /></label>
        <button className="btn btn-ghost btn-sm" disabled={weekOffset >= 12} onClick={() => setWeekOffset((offset) => offset + 1)}>Next week</button>
        <button className="btn btn-ghost btn-sm" disabled={!weekOffset} onClick={() => setWeekOffset(0)}>Today</button></div></div>
      <div className="table-wrap booking-schedule-wrap"><table className="booking-schedule"><thead><tr><th scope="col">Time</th>{dates.map((date) => <th key={dateKey(date)} scope="col" className={date.getUTCDay() === 0 ? 'booking-closed' : ''}>{formatDate(date)}{date.getUTCDay() === 0 && <small>Closed</small>}</th>)}</tr></thead><tbody>{HOURS.map((hour) => <tr key={hour}><th scope="row">{pad(hour)}:00</th>{dates.map((date) => {
        const slotBookings = confirmed.filter((booking) => datePart(booking.scheduled_at) === dateKey(date) && hourPart(booking.scheduled_at) <= hour
          && (hour - hourPart(booking.scheduled_at)) * 60 < booking.duration_minutes);
        return <td key={dateKey(date)} className={date.getUTCDay() === 0 ? 'booking-closed' : ''}>{slotBookings.map((booking) => <div className="booking-calendar-entry" key={booking.id}><strong>{booking.customer_name}</strong><span>{booking.bike_model}</span><small>{booking.service_type} · {booking.duration_minutes} min</small><small>BK-{booking.id}</small>{booking.service_type === 'Trade-in inspection' && <Link to="/admin/trade-ins">Inspection desk →</Link>}</div>)}</td>;
      })}</tr>)}</tbody></table></div>
    </section>

    {[{ title: 'My jobs awaiting completion', rows: due }, { title: 'Deposit refunds', rows: refunds, refund: true }]
      .filter(group => group.rows.length).map(({ title, rows, refund }) => (
        <section className="card mb" key={title}>
          <h2>{title}</h2>
          <Table rows={rows} columns={[
            { key: 'id', label: 'Booking', render: row => 'BK-' + row.id },
            { key: 'customer_name', label: 'Customer' },
            { key: 'service_type', label: 'Work' },
            { key: 'scheduled_at', label: 'Time', render: row => formatTime(row.scheduled_at || row.requested_at) },
            { key: 'action', label: 'Action', render: row => <button className="btn btn-sm" onClick={() => finish(row, refund)}>
              {refund ? 'Refund RM ' + Number(row.deposit_amount).toFixed(2) + ' (demo)' : 'Complete service'}
            </button> },
          ]} />
        </section>
      ))}
    <section className="card">
      <div className="card-head"><div><h2>Booking requests</h2><p className="muted">The first staff member to accept owns the request. Conflicting appointments are rejected by the schedule check.</p></div><Badge tone="amber">{pending.length} pending</Badge></div>
      {actionError && <p className="booking-error" role="alert">{actionError}</p>}
      {loading ? <p className="muted">Loading requests…</p> : <Table empty="No pending service requests." columns={[
        { key: 'requested_at', label: 'Preferred time', render: (row) => formatTime(row.requested_at) },
        { key: 'customer', label: 'Customer', render: (row) => <><strong>{row.customer_name}</strong><small className="muted" style={{ display: 'block' }}>{row.phone}</small></> },
        { key: 'bike', label: 'Motorcycle', render: (row) => <>{row.bike_model}{row.bike_year ? ` · ${row.bike_year}` : ''}{row.registration_no ? <small className="muted" style={{ display: 'block' }}>{row.registration_no}</small> : null}</> },
        { key: 'service', label: 'Requested work', render: (row) => <><strong>{row.service_type}</strong><small className="muted" style={{ display: 'block', maxWidth: 250 }}>{row.description}</small></> },
        { key: 'deposit', label: 'Deposit', render: (row) => Number(row.deposit_amount) > 0 ? `RM ${Number(row.deposit_amount).toFixed(2)} · ${row.deposit_status}` : 'Free installation' },
        { key: 'actions', label: 'Duration and decision', render: (row) => <div className="booking-admin-actions"><label className="field"><span>Estimated time needed</span><select value={durations[row.id] ?? 60} onChange={(event) => setDurations((current) => ({ ...current, [row.id]: event.target.value }))}><option value={30}>30 min</option><option value={60}>1 hour</option><option value={90}>1.5 hours</option><option value={120}>2 hours</option><option value={180}>3 hours</option></select></label><button disabled={row.deposit_status === 'DUE' || (row.service_type === 'Trade-in inspection' && user.role_id !== ROLE.STAFF)} className="btn btn-sm" onClick={() => decide(row, 'CONFIRMED')}>Accept booking</button><button className="btn btn-danger btn-sm" onClick={() => decide(row, 'REJECTED')}>Reject</button></div> },
      ]} rows={pending} />}
    </section>
  </>;
}
