// Shared UI building blocks. Everyone reuses these so all modules look consistent.

export function PageHeader({ title, subtitle, module, actions }) {
  return (
    <div className="page-header">
      <div>
        {module && <span className="module-tag">{module}</span>}
        <h1>{title}</h1>
        {subtitle && <p className="muted">{subtitle}</p>}
      </div>
      <div className="actions">{actions}</div>
    </div>
  );
}

export function StatCard({ label, value, hint, tone = 'default' }) {
  return (
    <div className={`stat-card tone-${tone}`}>
      <span className="stat-label">{label}</span>
      <span className="stat-value">{value}</span>
      {hint && <span className="stat-hint">{hint}</span>}
    </div>
  );
}

export function Badge({ children, tone = 'grey' }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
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
    <div className="table-wrap">
      <table>
        <thead>
          <tr>{columns.map((c) => <th key={c.key} style={{ textAlign: c.align ?? 'left' }}>{c.label}</th>)}</tr>
        </thead>
        <tbody>
          {rows.length === 0 && <tr><td colSpan={columns.length} className="muted center">{empty}</td></tr>}
          {rows.map((r, i) => (
            <tr key={r.id ?? i}>
              {columns.map((c) => <td key={c.key} style={{ textAlign: c.align ?? 'left' }}>{c.render ? c.render(r) : r[c.key]}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Modal({ open, title, onClose, children, footer }) {
  if (!open) return null;
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>{title}</h3>
          <button className="icon-btn" onClick={onClose} aria-label="Close">×</button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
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
