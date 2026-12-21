// Shared UI building blocks. Everyone reuses these so all modules look consistent.
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';

// Small labels above page titles ("Module 3" and so on) were removed; the page title says enough.
export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="page-header">
      <div>
        <h1>{title}</h1>
        {subtitle && <p className="muted">{subtitle}</p>}
      </div>
      <div className="actions">{actions}</div>
    </div>
  );
}

// `to` turns the figure into a link. A red figure is only highlighted when there is something to act on.
export function StatCard({ label, value, hint, tone = 'default', to }) {
  const Tag = to ? Link : 'div';
  const alert = tone === 'red' && value !== 0;
  return (
    <Tag to={to} className={`stat-card tone-${tone} ${alert ? 'is-alert' : ''}`}>
      <span className="stat-label">{label}</span>
      <span className="stat-value">{value}</span>
      {hint && <span className="stat-hint">{hint}</span>}
    </Tag>
  );
}

// Status badges read as "Ready for pickup"; short codes keep their capitals.
export function Badge({ children, tone = 'grey' }) {
  return <span className={`badge badge-${tone} ${['POS', 'OK'].includes(children) ? 'keep-caps' : ''}`}>{children}</span>;
}

export function Card({ title, children, actions, className = '' }) {
  return (
    <section className={`card ${className}`}>
      {(title || actions) && (
        <div className="card-head">
          <h3>{title}</h3>
          <div>{actions}</div>
        </div>
      )}
      {children}
    </section>
  );
}

// columns: [{ key, label, render?: (row) => node, align? }]
export function Table({ columns, rows, empty = 'No records.' }) {
  return (
    <div className="table-wrap adaptive-table">
      <table>
        <thead>
          <tr>{columns.map((c) => <th key={c.key} style={{ textAlign: c.align ?? 'left' }}>{c.label}</th>)}</tr>
        </thead>
        <tbody>
          {rows.length === 0 && <tr><td colSpan={columns.length} className="muted center">{empty}</td></tr>}
          {rows.map((r, i) => (
            <tr key={r.id ?? i}>
              {columns.map((c) => <td data-label={typeof c.label === 'string' ? c.label : ''} key={c.key} style={{ textAlign: c.align ?? 'left' }}>{c.render ? c.render(r) : r[c.key]}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Pass `onSubmit` to make the window a form: required fields are checked, Enter saves,
// and the buttons lock until the request finishes so a double click cannot save twice.
export function Modal({ open, title, onClose, onSubmit, children, footer }) {
  const [busy, setBusy] = useState(false);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => { if (event.key === 'Escape') close.current?.(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);
  if (!open) return null;
  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try { await onSubmit(); } catch { /* The shared alert shows the server message. */ } finally { setBusy(false); }
  };
  const content = <>
    <div className="modal-body">{children}</div>
    {footer && <div className="modal-foot">{footer}</div>}
  </>;
  return (
    <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : undefined}>
        <div className="modal-head">
          <h3>{title}</h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">×</button>
        </div>
        {onSubmit ? <form className="modal-form" onSubmit={submit}><fieldset disabled={busy}>{content}</fieldset></form> : content}
      </div>
    </div>
  );
}

export function Field({ label, children }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}

// Simple horizontal bar chart (no chart library needed)
export function BarList({ data, format = (v) => v, tone = 'accent' }) {
  const max = Math.max(...data.map((d) => d.value), 1);
  return (
    <div className="barlist">
      {data.map((d) => (
        <div key={d.label} className="barlist-row">
          <span className="barlist-label">{d.label}</span>
          <div className="barlist-track"><div className={`barlist-fill fill-${tone}`} style={{ width: `${(d.value / max) * 100}%` }} /></div>
          <span className="barlist-value">{format(d.value)}</span>
        </div>
      ))}
    </div>
  );
}

// One bar per day. Point at (or tap) a bar to read its value in the line above the chart.
export function DayBars({ data, format = (v) => v, summary }) {
  const [active, setActive] = useState(null);
  const max = Math.max(...data.map((d) => d.value), 1);
  const point = active === null ? null : data[active];
  const ticks = data.length < 3 ? data.map((_, i) => i) : [0, Math.floor((data.length - 1) / 2), data.length - 1];
  return (
    <figure className="daybars" onMouseLeave={() => setActive(null)}>
      <figcaption>{point ? <><strong>{format(point.value)}</strong> on {point.label}</> : summary}</figcaption>
      <div className="daybars-plot" role="img" aria-label={data.map((d) => `${d.label}: ${format(d.value)}`).join(', ')}>
        {data.map((d, i) => <div key={d.label} className={`daybar ${active === i ? 'active' : ''}`} onMouseEnter={() => setActive(i)} onClick={() => setActive(i)}>
          <span style={{ height: `${(d.value / max) * 100}%` }} />
        </div>)}
      </div>
      <div className="daybars-axis">{ticks.map((i) => <span key={i}>{data[i].label}</span>)}</div>
    </figure>
  );
}
