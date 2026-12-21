import PartPhoto from './PartPhoto.jsx';
import { Link } from 'react-router-dom';
import { useState } from 'react';
import { toast } from '../../components/dialog.js';
import { Card, Field, Modal } from '../../components/ui.jsx';
import { api } from '../../api/client.js';
import { useApi } from '../../hooks/useApi.js';

export default function ReplacementDesk({ staff = false }) {
  const [rows, setRows] = useApi('/replacement-inspections');
  const [item, setItem] = useState(null);
  const [busy, setBusy] = useState(false);
  async function save(event) {
    event.preventDefault();
    if (busy || item.preparing) return;
    setBusy(true);
    try {
      const saved = await api.post(`/replacement-inspections/${item.booking_id}/decision`, {
        ...item, points: Number(item.points),
      });
      setRows(rows.map(row => row.booking_id === saved.booking_id ? { ...row, ...saved, booking_status: 'COMPLETED' } : row));
      setItem(null);
      toast('Inspection recorded');
    } catch { /* Shared alert displays the server message. */ }
    finally { setBusy(false); }
  }
  return <Card className="mb" title="Replacement part inspections">
    {!rows.length && <p className="muted">{staff ? 'Confirm a trade-in appointment in Service bookings to inspect the part.' : 'No replacement inspections yet.'}</p>}
    {rows.map(row => <article className="inspection-ticket" key={row.booking_id}>
      <small>BK-{row.booking_id} · {row.scheduled_at}</small><h3>{row.part_name}</h3>
      <p>{row.bike} · Replacement: {row.replacement}</p>
      <strong>{row.outcome || row.booking_status}</strong>
      {row.listing_id && <p><Link className="link-btn" to={`/shop?browse=used&product=${row.listing_id}`}>View second-hand listing →</Link></p>}
      {row.outcome && <p>{row.notes} · {row.points} points</p>}
      {staff && row.booking_status === 'CONFIRMED' && <button className="btn" onClick={() => setItem({
        booking_id: row.booking_id, part_name: row.part_name, listing_name: row.part_name, image_url: '', notes: '', points: '', price: '', outcome: 'RESALE',
      })}>Inspect at shop</button>}
    </article>)}
    <Modal open={!!item} title={item?.part_name} onClose={() => !busy && setItem(null)}>
      {item && <form className="account-form" onSubmit={save}>
        <Field label="Physical inspection decision"><select value={item.outcome} onChange={e => setItem({ ...item, outcome: e.target.value })}>
          <option value="RESALE">Accept · list usable part for resale</option>
          <option value="UNUSABLE">Accept · unusable part</option><option value="REJECTED">Reject part</option></select></Field>
        {item.outcome === 'RESALE' && <>
          <Field label="Marketplace title"><input required maxLength={150} value={item.listing_name} onChange={e => setItem({ ...item, listing_name: e.target.value })} /></Field>
          <PartPhoto item={item} setItem={setItem} />
          {!item.photo_data && <Field label="Photo link (optional)"><input type="url" pattern="https://.+" maxLength={255} placeholder="https://…" value={item.image_url} onChange={e => setItem({ ...item, image_url: e.target.value })} /></Field>}
          <small>Check the title and describe any wear or missing hardware. Only share public product photos without personal details.</small>
        </>}
        <Field label={item.outcome === 'RESALE' ? 'Condition description shown to shoppers' : 'Inspection notes'}><textarea required maxLength={1000} value={item.notes} onChange={e => setItem({ ...item, notes:e.target.value })} /></Field>
        {item.outcome === 'RESALE' && <Field label="Resale price (RM)"><input required type="number" min=".01" max="99999999.99" step=".01" value={item.price} onChange={e => setItem({ ...item, price:e.target.value })} /></Field>}
        {item.outcome !== 'REJECTED' && <Field label="Points to credit"><input required type="number" min="1" max="100000" value={item.points} onChange={e => setItem({ ...item, points:e.target.value })} /></Field>}
        <button className="btn" disabled={busy || item.preparing}>Confirm final decision</button>
      </form>}
    </Modal>
  </Card>;
}
