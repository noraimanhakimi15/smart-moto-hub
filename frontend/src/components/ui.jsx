import { isValidElement, useState } from 'react';

// Shared UI building blocks. Everyone reuses these so all modules look consistent.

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
  const [query, setQuery] = useState('');
  const normalizedQuery = query.trim().toLowerCase();
  const filteredRows = normalizedQuery ? rows.filter((row) => {
    const cellValues = columns.map((column) => column.render ? column.render(row) : row[column.key]);
    return searchableText([row, ...cellValues]).toLowerCase().includes(normalizedQuery);
  }) : rows;

  return (
    <>
      <div className="table-tools">
        <label className="table-filter">
          <span className="sr-only">Search table records</span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search records..."
          />
          {query && <button type="button" className="table-filter-clear" aria-label="Clear search" onClick={() => setQuery('')}>×</button>}
        </label>
        <span className="table-result-count" aria-live="polite">
          {normalizedQuery ? `${filteredRows.length} of ${rows.length} records` : `${rows.length} record${rows.length === 1 ? '' : 's'}`}
        </span>
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>{columns.map((c) => <th key={c.key} style={{ textAlign: c.align ?? 'left' }}>{c.label}</th>)}</tr>
          </thead>
          <tbody>
            {filteredRows.length === 0 && <tr><td colSpan={columns.length} className="muted center">{normalizedQuery ? 'No matching records.' : empty}</td></tr>}
            {filteredRows.map((r, i) => (
              <tr key={r.id ?? i}>
                {columns.map((c) => <td key={c.key} style={{ textAlign: c.align ?? 'left' }}>{c.render ? c.render(r) : r[c.key]}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function searchableText(value) {
  if (value == null || typeof value === 'boolean' || typeof value === 'function') return '';
  if (Array.isArray(value)) return value.map(searchableText).join(' ');
  if (isValidElement(value)) return searchableText(value.props);
  if (typeof value === 'object') return Object.values(value).map(searchableText).join(' ');
  return String(value);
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
