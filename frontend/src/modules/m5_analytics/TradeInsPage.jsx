import { Link } from 'react-router-dom';
import PartPhoto from './PartPhoto.jsx';
import ReplacementDesk from './ReplacementDesk.jsx';
import { useState } from 'react';
import { PageHeader, Badge, Modal, Field, Card, StatCard, BarList, Table } from '../../components/ui.jsx';
import { rm, useApi } from '../../hooks/useApi.js';
import { toast } from '../../components/dialog.js';
import { api } from '../../api/client.js';

import { useAuth, ROLE } from '../../context/auth.js';

const LANES = [
  { title: 'Inspection', statuses: ['ASSESSED'], tone: 'amber' },
  { title: 'Accepted & resale', statuses: ['ACCEPTED', 'LISTED'], tone: 'green' },
  { title: 'Closed', statuses: ['REJECTED', 'RECYCLED'], tone: 'grey' },
];
const format = value => value.charAt(0) + value.slice(1).toLowerCase();
const EMPTY = { product_desc: '', material: 'Part', weight_kg: 0, customer_id: '', item_condition: 'UNKNOWN', status: 'ASSESSED', resale_price: '', inspection_notes: '' };

export default function TradeInsPage() {
  const [rows, setRows] = useApi('/trade-ins');
  const [categories] = useApi('/categories');
  const [users] = useApi('/users');
  const { user } = useAuth();
  const manager = user.role_id === ROLE.MANAGER;
  const [inspections] = useApi('/replacement-inspections', manager);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [editing, edit] = useState(null);
  const [step, setStep] = useState(1);
  function setEditing(value) {
    if (!value) setStep(1);
    edit(value);
  }
  const listingError = editing?.status !== 'LISTED' ? '' :
    !['GOOD','FAIR'].includes(editing.item_condition) ? 'Only Good or Fair parts can be listed. Go back to review condition.' :
    !editing.listing_id && !editing.category_id ? 'Choose a marketplace category.' :
    !(editing.resale_price > 0) ? 'Enter a positive resale price.' : '';
  const save = async () => {
    const rec = { ...editing, customer_id: editing.customer_id ? Number(editing.customer_id) : null, resale_price: editing.resale_price === '' ? null : editing.resale_price === null ? null : Number(editing.resale_price) };
    if (busy || rec.preparing || !rec.product_desc.trim()) return;
    setBusy(true);
    try {
    const saved = editing.id ? await api.put(`/trade-ins/${editing.id}`, rec) : await api.post('/trade-ins', rec);
    setRows(editing.id ? rows.map((row) => (row.id === saved.id ? saved : row)) : [...rows, saved]);
    setEditing(null);
    toast(saved.status === 'LISTED' ? 'Published in Second-hand' : 'Inspection saved');
    } catch { /* API errors appear in the shared alert. */ } finally { setBusy(false); }
  };
  const customer = row => row.customer ?? users.find(u => u.id === row.customer_id)?.full_name ?? 'Walk-in';
  const completedInspections = inspections.filter(i => i.outcome).map(i => ({
    id: 'BK-' + i.booking_id, linked: true, created_at: i.scheduled_at, product_desc: i.part_name,
    item_condition: { RESALE: 'Usable', UNUSABLE: 'Unusable', REJECTED: 'Declined' }[i.outcome],
    status: { RESALE: 'LISTED', UNUSABLE: 'ACCEPTED', REJECTED: 'REJECTED' }[i.outcome],
    customer: i.customer, resale_price: i.resale_price, points: i.points, listing_id: i.listing_id,
  }));
  const visible = [...rows, ...completedInspections].filter(row => (!status || row.status === status)
    && (!from || row.created_at.slice(0, 10) >= from) && (!to || row.created_at.slice(0, 10) <= to)
    && [row.product_desc, customer(row), row.id].join(' ').toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));

  return (
    <>
      <PageHeader title={manager ? 'Trade-in review' : 'Trade-in inspection desk'}
        subtitle={manager ? 'Review inspection outcomes, resale prices and decisions.' : 'Review walk-in parts and record the workshop’s decision.'}
        actions={!manager && <button className="btn" onClick={() => setEditing({ ...EMPTY })}>Record walk-in part</button>} />
      {!manager && <ReplacementDesk staff />}
      <div className="toolbar inspection-filter">
        <input type="search" aria-label="Search inspections" placeholder="Find a part, customer or inspection number" value={search} onChange={e => setSearch(e.target.value)} />
        {manager && <><label>From <input type="date" value={from} max={to} onChange={e => setFrom(e.target.value)} /></label>
          <label>To <input type="date" value={to} min={from} onChange={e => setTo(e.target.value)} /></label></>}
        <select aria-label="Inspection outcome" value={status} onChange={e => setStatus(e.target.value)}>
          <option value="">All outcomes</option>{LANES.flatMap(lane => lane.statuses).map(s => <option value={s} key={s}>{format(s)}</option>)}
        </select>
      </div>
      {manager ? <>
        <div className="grid grid-3 mb">
          <StatCard label="Inspections in selection" value={visible.length} />
          <StatCard label="Listed parts" value={visible.filter(r => r.status === 'LISTED').length} />
          <StatCard label="Listed asking value" value={rm(visible.filter(r => r.status === 'LISTED').reduce((sum, r) => sum + Number(r.resale_price || 0), 0))} tone="accent" />
        </div>
        <Card title="Assessment outcomes" className="mb"><BarList data={LANES.flatMap(lane => lane.statuses)
          .map(key => ({ label: format(key), value: visible.filter(r => r.status === key).length }))} /></Card>
        <Table rows={visible} empty="No inspections match." columns={[
          { key: 'created_at', label: 'Date' }, { key: 'product_desc', label: 'Part' },
          { key: 'item_condition', label: 'Condition', render: r => format(r.item_condition || 'UNKNOWN') }, { key: 'status', label: 'Outcome', render: r => <Badge tone={LANES.find(lane => lane.statuses.includes(r.status))?.tone}>{format(r.status)}</Badge> },
          { key: 'resale_price', label: 'Asking price', render: r => r.resale_price ? rm(r.resale_price) : '—' },
          { key: 'review', label: 'Review', render: r => r.linked ? <><strong>{r.points} pts</strong>{r.listing_id && <p><Link to={`/shop?product=${r.listing_id}`}>View listing</Link></p>}</> : <button className="link-btn" onClick={() => setEditing({ ...r })}>Review decision</button> },
        ]} />
      </> : <div className="inspection-board">{LANES.map(lane => {
        const cards = visible.filter(row => lane.statuses.includes(row.status ?? 'ASSESSED'));
        return <section key={lane.title} className={`inspection-lane ${lane.tone}`}>
          <header><h2>{lane.title}</h2><span>{cards.length}</span></header>
          {cards.map(row => <article className="inspection-ticket" key={row.id}>
            <small>#{row.id} · {row.created_at}</small><h3>{row.product_desc}</h3><p>{customer(row)}</p>
            <Badge tone={lane.tone}>{format(row.status ?? 'ASSESSED')}</Badge>
            <dl><dt>Condition</dt><dd>{format(row.item_condition || 'UNKNOWN')}</dd>
              {row.resale_price > 0 && <><dt>Resale price</dt><dd>{rm(row.resale_price)}</dd></>}
              {row.status === 'RECYCLED' && <><dt>Weight</dt><dd>{row.weight_kg} kg</dd></>}
            </dl>
            {row.inspection_notes && <p className="inspection-note">{row.inspection_notes}</p>}
            {row.status === 'LISTED' && row.listing_id && <Link to={`/shop?browse=used&product=${row.listing_id}`}>View second-hand listing →</Link>}
            <footer><button className="link-btn" onClick={() => setEditing({ ...row })}>Open inspection →</button>
              </footer>
          </article>)}
          {!cards.length && <p className="lane-empty">No items here. Check the other stages or clear your filters.</p>}
        </section>;
      })}</div>}
      <Modal open={!!editing} title={editing?.id ? 'Edit trade-in' : 'Log trade-in'} onClose={() => setEditing(null)}
        footer={<><button className="btn btn-ghost" onClick={() => setEditing(null)}>Cancel</button>{step === 1 ? <button className="btn" disabled={!editing?.product_desc?.trim() || editing?.preparing} onClick={() => setStep(2)}>Next</button> : <><button className="btn btn-ghost" disabled={busy} onClick={() => setStep(1)}>Back</button><button className="btn" disabled={busy || editing?.preparing || !editing?.product_desc?.trim() || !!listingError} onClick={save}>{editing?.status === 'LISTED' ? 'Save & publish' : 'Save inspection'}</button></>}</>}>
        {editing && (
          <div className="form-grid" key={step}>
            <strong className="full" aria-live="polite">{step === 1 ? '1 of 2 · Inspect the part' : '2 of 2 · Choose what happens next'}</strong>
            {step === 1 ? <>
            <div className="full"><Field label="Item description"><input value={editing.product_desc} onChange={(e) => setEditing({ ...editing, product_desc: e.target.value })} /></Field></div>
            <PartPhoto item={editing} setItem={setEditing} />
            <Field label="Condition"><select value={editing.item_condition ?? 'UNKNOWN'} onChange={(e) => setEditing({ ...editing, item_condition: e.target.value })}>{['UNKNOWN', 'GOOD', 'FAIR', 'UNUSABLE'].map((m) => <option key={m} value={m}>{format(m)}</option>)}</select></Field>
            <small className="full">For replacement points, use the customer’s booked inspection instead.</small>
            </> : <>
            <div className="full">{editing.product_desc} · {format(editing.item_condition || 'UNKNOWN')}</div>
            <Field label="Assessment outcome"><select value={editing.status ?? 'ASSESSED'} onChange={(e) => setEditing({ ...editing, status: e.target.value })}>{['ASSESSED', 'ACCEPTED', 'LISTED', 'RECYCLED', 'REJECTED'].map((m) => <option key={m} value={m}>{{ASSESSED:'Save for later',ACCEPTED:'Keep in workshop',LISTED:'List for resale',RECYCLED:'Recycle',REJECTED:'Reject'}[m]}</option>)}</select></Field>
            {editing.status === 'LISTED' ? <>
              <Field label="Marketplace category"><select value={editing.category_id ?? ''} onChange={e => setEditing({ ...editing, category_id: e.target.value })}>
                <option value="">{editing.listing_id ? 'Keep current category' : 'Choose category'}</option>
                {categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
              </select></Field>
              <Field label="Condition shown to shoppers"><textarea maxLength={500} value={editing.public_notes ?? ''} onChange={e => setEditing({ ...editing, public_notes: e.target.value })} /></Field>

            <Field label="Resale price (RM)"><input type="number" min="0" step="0.01" value={editing.resale_price ?? ''} onChange={(e) => setEditing({ ...editing, resale_price: e.target.value === '' ? null : Number(e.target.value) })} /></Field>
            </> : null}
            {editing.status === 'RECYCLED' && <>
            <Field label="Material (for recycling records)"><input value={editing.material} onChange={(e) => setEditing({ ...editing, material: e.target.value })} /></Field>
            <Field label="Weight (kg, only for recycled items)"><input type="number" min="0" step="0.1" value={editing.weight_kg} onChange={(e) => setEditing({ ...editing, weight_kg: Number(e.target.value) })} /></Field>
            </>}
            {listingError && <small className="full" role="status">{listingError}</small>}
            <div className="full"><Field label="Private inspection notes"><textarea maxLength="1000" value={editing.inspection_notes ?? ''} onChange={(e) => setEditing({ ...editing, inspection_notes: e.target.value })} /></Field></div>
            <div className="full"><Field label="Customer (optional)"><select value={editing.customer_id ?? ''} onChange={(e) => setEditing({ ...editing, customer_id: e.target.value })}><option value="">Walk-in</option>{users.filter((u) => u.role_id === 3).map((u) => <option key={u.id} value={u.id}>{u.full_name}</option>)}</select></Field></div>
            </>}
          </div>
        )}
      </Modal>
    </>
  );
}
