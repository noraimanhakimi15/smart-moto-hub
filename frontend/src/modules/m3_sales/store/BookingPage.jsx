import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../../../api/client.js';
import { useAuth } from '../../../context/auth.js';
import { useApi } from '../../../hooks/useApi.js';

const HOURS = [10, 11, 12, 13, 14, 15, 16, 17];
const pad = (value) => String(value).padStart(2, '0');
const localDateKey = (date) => `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
const slotKey = (date, hour) => `${localDateKey(date)}T${pad(hour)}:00`;
const formatDay = (date) => new Intl.DateTimeFormat(undefined, { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' }).format(date);
const formatKualaLumpur = (value) => {
  const normalized = /(?:Z|[+-]\d{2}:\d{2})$/i.test(value) ? value : `${value.replace(' ', 'T')}+08:00`;
  return new Intl.DateTimeFormat(undefined, { timeZone: 'Asia/Kuala_Lumpur', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(normalized));
};

export default function BookingPage() {
  const { user } = useAuth();
  const [params] = useSearchParams();
  return <BookingForm key={params.toString()} params={params} user={user} />;
}

function BookingForm({ params, user }) {
  const [lines, , loadingLines] = useApi('/order-items');
  const [returns, , loadingReturns] = useApi('/returns');
  const [inspections, , loadingInspections] = useApi('/replacement-inspections');
  const eligibleLines = lines.filter(line => {
    const reserved = inspections.filter(row => row.order_item_id === line.id &&
      !['CANCELLED', 'REJECTED'].includes(row.booking_status)).length;
    const returned = returns.filter(row => row.order_item_id === line.id && row.status !== 'REJECTED')
      .reduce((sum, row) => sum + row.quantity, 0);
    return line.quantity > reserved + returned;
  });
  const [products, , loadingProducts] = useApi('/products');
  const checkingParts = loadingLines || loadingProducts || loadingReturns || loadingInspections;
  const navigate = useNavigate();
  const [orders] = useApi('/orders');
  const [models] = useApi('/motorcycle-models');
  const [weekOffset, setWeekOffset] = useState(0);
  const [selected, setSelected] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [paying, setPaying] = useState(false);
  const [saved, setSaved] = useState(null);
  const [form, setForm] = useState({ customer_name: user?.full_name ?? '', phone: user?.phone ?? '', bike_model: '', bike_year: '', registration_no: '', service_type: params.has('trade') ? 'Trade-in inspection' : params.has('order') ? 'Install purchased part' : 'Installation consultation', description: '', order_id: params.get('order') || '', order_item_id: '', part_name: '' });

  const replacements = eligibleLines.filter(line => line.order_id === Number(form.order_id))
    .map(line => ({ line, product: products.find(p => p.id === line.product_id) }))
    .filter(({ product }) => product && product.catalog_source !== 'X-One second-hand');

  const today = useMemo(() => {
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kuala_Lumpur', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
    const fields = Object.fromEntries(parts.map((part) => [part.type, part.value]));
    return new Date(Date.UTC(Number(fields.year), Number(fields.month) - 1, Number(fields.day)));
  }, []);
  const dates = useMemo(() => Array.from({ length: 7 }, (_, index) => {
    const date = new Date(today);
    date.setUTCDate(today.getUTCDate() + (weekOffset * 7) + index);
    return date;
  }), [today, weekOffset]);
  const [mobileDate, setMobileDate] = useState(today);
  function jumpDate(date) {
    setMobileDate(date);
    const offset = Math.floor((date.getTime() - today.getTime()) / 604800000);
    setWeekOffset(Math.max(0, Math.min(12, offset)));
    setSelected('');
  }
  function jumpMonth(direction) {
    const start = dates[0];
    const month = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + direction, 1));
    const lastDay = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 0)).getUTCDate();
    month.setUTCDate(Math.min(start.getUTCDate(), lastDay));
    jumpDate(month);
  }
  const paidOrders = orders.filter((order) => order.customer_id === user?.id && !['PENDING', 'CANCELLED'].includes(order.status));

  const change = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const slotIsPast = (date, hour) => {
    const key = localDateKey(date);
    const todayKey = localDateKey(today);
    if (key !== todayKey) return key < todayKey;
    const now = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kuala_Lumpur', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map((part) => [part.type, part.value]));
    return hour * 60 <= Number(now.hour) * 60 + Number(now.minute);
  };
  const chooseSlot = (date, hour) => {
    if (date.getUTCDay() === 0 || slotIsPast(date, hour)) return;
    setMobileDate(date);
    setSelected(slotKey(date, hour));
    setError('');
  };

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    if (!selected) return setError('Choose a future date and time in the schedule.');
    setSaving(true);
    try {
      const result = await api.post('/bookings', { ...form, bike_year: form.bike_year || null, order_id: form.order_id || null, requested_at: `${selected}:00+08:00` });
      setSaved(result);
    } catch (err) {
      setError(err.message || 'Could not submit the booking. Please try again.');
    } finally {
      setSaving(false);
    }
  };
  const payDeposit = async () => {
    setPaying(true);
    setError('');
    try {
      const result = await api.post(`/bookings/${saved.id}/simulate-deposit`, {});
      setSaved(result.booking);
    } catch (err) {
      setError(err.message || 'Could not record the simulated deposit.');
    } finally {
      setPaying(false);
    }
  };

  if (!user) return <section className="card booking-login"><h1>Book a service</h1><p>Sign in as a customer to request an installation or consultation.</p><button className="btn" onClick={() => navigate('/login')}>Sign in</button></section>;
  if (saved) return <section className="card booking-success"><span className={`badge ${saved.status === 'CONFIRMED' ? 'badge-green' : 'badge-amber'}`}>{saved.status}</span><h1>Booking request received</h1><p>Reference <strong className="mono">BK-{saved.id}</strong>. Your preferred slot is <strong>{formatKualaLumpur(saved.requested_at)}</strong>.</p><p>A staff member must confirm the time. {saved.deposit_amount > 0 ? `Consultation deposit: RM ${Number(saved.deposit_amount).toFixed(2)} (${saved.deposit_status}).` : 'Installation is complimentary because this request is linked to a paid order.'}</p>{saved.deposit_amount > 0 && saved.deposit_status !== 'PAID' && <button className="btn" disabled={paying} onClick={payDeposit}>{paying ? 'Processing…' : 'Pay RM10 deposit (demo)'}</button>}<p className="muted">Demo payment only; no real money is charged. If the shop rejects a paid request, the deposit is marked for refund.</p>{error && <p className="booking-error" role="alert">{error}</p>}<div className="booking-success-actions"><button className="btn btn-ghost" onClick={() => navigate('/shop/bookings')}>View booking history</button><button className="btn btn-ghost" onClick={() => navigate('/shop/orders')}>View my orders</button></div></section>;

  return <>
    <header className="page-header"><div><span className="module-tag">Service booking</span><h1>Book installation or consultation</h1><p className="muted">Choose a preferred time. Staff will confirm the final slot.</p></div></header>
    <form className="booking-layout" onSubmit={submit}>
      <section className="card">
        <div className="card-head"><div><h2>1. Choose a preferred slot</h2><p className="muted">Open Monday–Saturday, 10:00–18:00. Sunday is closed.</p></div><div className="booking-week-actions">
          <button type="button" className="btn btn-ghost btn-sm" disabled={!weekOffset} onClick={() => jumpMonth(-1)}>Previous month</button>
          <label>Choose another week <input type="date" aria-label="Choose another week" min={localDateKey(today)}
            max={localDateKey(new Date(today.getTime() + 90 * 86400000))} value={localDateKey(dates[0])}
            onChange={e => { if (e.target.value && e.target.validity.valid) jumpDate(new Date(e.target.value)); }} /></label>
          <button type="button" className="btn btn-ghost btn-sm" disabled={weekOffset >= 12} onClick={() => jumpMonth(1)}>Next month</button></div></div>
        <div className="small-slots">
          <label>Appointment date<input type="date" min={localDateKey(today)} max={localDateKey(new Date(today.getTime()+90*86400000))}
            value={localDateKey(mobileDate)} onChange={e => { if (e.target.value && e.target.validity.valid) jumpDate(new Date(e.target.value)); }} /></label>
          <strong>{formatDay(mobileDate)}</strong>
          {!mobileDate.getUTCDay() ? <p>Closed on Sundays. Choose another day.</p>
            : HOURS.every(h => slotIsPast(mobileDate,h)) ? <p>No times left today. Choose a later date.</p>
            : <div>{HOURS.map(h => <button type="button" key={h} className="btn btn-ghost" disabled={slotIsPast(mobileDate,h)}
              aria-pressed={selected === slotKey(mobileDate,h)} onClick={() => chooseSlot(mobileDate,h)}>{pad(h)}:00</button>)}</div>}
        </div>
        <div className="table-wrap booking-schedule-wrap"><table className="booking-schedule"><thead><tr><th scope="col">Time</th>{dates.map((date) => <th scope="col" key={localDateKey(date)} className={date.getUTCDay() === 0 ? 'booking-closed' : ''}>{formatDay(date)}{date.getUTCDay() === 0 && <small>Closed</small>}</th>)}</tr></thead><tbody>{HOURS.map((hour) => <tr key={hour}><th scope="row">{`${pad(hour)}:00`}</th>{dates.map((date) => {
          const key = slotKey(date, hour);
          const closed = date.getUTCDay() === 0;
          const past = slotIsPast(date, hour);
          const maxDate = new Date(today);
          maxDate.setUTCDate(today.getUTCDate() + 90);
          const outsideRange = localDateKey(date) > localDateKey(maxDate);
          const disabled = closed || past || outsideRange;
          return <td key={key}><button type="button" className={`booking-slot ${selected === key ? 'selected' : ''}`} disabled={disabled} aria-pressed={selected === key} aria-label={`${formatDay(date)} at ${pad(hour)}:00${disabled ? ', unavailable' : ', request this time'}`} onClick={() => chooseSlot(date, hour)}>{closed ? 'Closed' : past ? 'Passed' : outsideRange ? 'Unavailable' : selected === key ? 'Selected' : 'Request'}</button></td>;
        })}</tr>)}</tbody></table></div>
        <p className="booking-hint">Past dates and times are disabled. “Request” means your preferred time; it is confirmed only after staff accepts.</p>
      </section>

      <section className="card">
        <div className="card-head"><div><h2>2. Tell us about your bike</h2><p className="muted">Fields marked * are required.</p></div></div>
        <div className="form-grid">
          <label className="field">Name *<input required maxLength={100} value={form.customer_name} onChange={(e) => change('customer_name', e.target.value)} /></label>
          <label className="field">Phone *<input required type="tel" maxLength={20} value={form.phone} onChange={(e) => change('phone', e.target.value)} /></label>
          <label className="field">Bike model *<input required list="booking-bike-models" maxLength={100} placeholder="e.g. Yamaha Y15ZR" value={form.bike_model} onChange={(e) => change('bike_model', e.target.value)} /><datalist id="booking-bike-models">{models.map((model) => <option key={model.id} value={`${model.brand} ${model.model}`} />)}</datalist></label>
          <label className="field">Year<input type="number" min="1950" max={new Date().getFullYear() + 1} value={form.bike_year} onChange={(e) => change('bike_year', e.target.value)} /></label>
          <label className="field">Registration number (optional)<input maxLength={20} value={form.registration_no} onChange={(e) => change('registration_no', e.target.value)} /></label>
          <label className="field">Service type *<select required value={form.service_type} onChange={(e) => change('service_type', e.target.value)}><option>Installation consultation</option><option>Install purchased part</option><option>Trade-in inspection</option><option>Repair / troubleshooting</option><option>Maintenance</option><option>Other</option></select></label>
          <label className="field full">Describe what you want done *<textarea required minLength={5} maxLength={1000} rows={4} placeholder="Tell us about the part, issue, or work you need." value={form.description} onChange={(e) => change('description', e.target.value)} /></label>
          {form.service_type === 'Trade-in inspection' && <>
            <label className="field">Old motorcycle part<input required maxLength={150} value={form.part_name} placeholder="e.g. Y15ZR rear sport rim" onChange={e => change('part_name', e.target.value)} /></label>
            <label className="field">Purchased replacement<select required value={form.order_item_id} onChange={e => change('order_item_id', e.target.value)}>
              <option value="">{checkingParts ? 'Checking parts…' : form.order_id && !replacements.length
                ? 'No eligible replacement left on this order' : 'Choose a part from your paid order'}</option>
              {!checkingParts && replacements.map(({ line, product }) =>
                <option key={line.id} value={line.id}>{product.name} · #{line.id}</option>)}
            </select></label>
          </>}
          <label className="field full">Link a paid order for free installation (optional)<select value={form.order_id} required={form.service_type === 'Trade-in inspection'} onChange={e => setForm({ ...form, order_id: e.target.value, order_item_id: '' })}><option value="">Consultation / no order — RM10 deposit applies</option>{paidOrders.map((order) => <option key={order.id} value={order.id}>Order #{order.id} · RM {Number(order.total_amount).toFixed(2)}</option>)}</select></label>
        </div>
        {selected && <p className="booking-selected">Preferred time: <strong>{formatKualaLumpur(`${selected}:00+08:00`)}</strong></p>}
        {error && <p className="booking-error" role="alert">{error}</p>}
        <div className="booking-submit"><span className="muted">Request only; the shop confirms availability.</span><button className="btn" disabled={saving}>{saving ? 'Sending…' : 'Send booking request'}</button></div>
      </section>
    </form>
  </>;
}
