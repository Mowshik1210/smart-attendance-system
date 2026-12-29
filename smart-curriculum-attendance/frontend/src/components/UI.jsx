import { Search } from 'lucide-react'
import { STATUS_LABEL, titleCase } from '../utils/format'

export function Card({ title, subtitle, actions, children, bodyClass = '', className = '' }) {
  return (
    <section className={`card ${className}`}>
      {(title || actions) && (
        <header className="card-header">
          <div>
            {title && <h3>{title}</h3>}
            {subtitle && <div className="xsmall muted">{subtitle}</div>}
          </div>
          <div className="spacer" />
          {actions}
        </header>
      )}
      <div className={`card-body ${bodyClass}`}>{children}</div>
    </section>
  )
}

/** Card with no inner padding — used when the body is a table or list. */
export function PlainCard({ title, subtitle, actions, children, className = '' }) {
  return (
    <section className={`card ${className}`}>
      {(title || actions) && (
        <header className="card-header">
          <div>
            {title && <h3>{title}</h3>}
            {subtitle && <div className="xsmall muted">{subtitle}</div>}
          </div>
          <div className="spacer" />
          {actions}
        </header>
      )}
      {children}
    </section>
  )
}

export function StatCard({ icon: Icon, label, value, hint, tone = '' }) {
  return (
    <article className="stat-card">
      {Icon && (
        <div className={`stat-icon ${tone}`}>
          <Icon size={20} />
        </div>
      )}
      <div style={{ minWidth: 0 }}>
        <div className="stat-label">{label}</div>
        <div className="stat-value">{value}</div>
        {hint && <div className="stat-hint">{hint}</div>}
      </div>
    </article>
  )
}

export function StatusBadge({ status }) {
  if (!status) return <span className="badge">—</span>
  const key = String(status).toLowerCase()
  return <span className={`badge ${key}`}>{STATUS_LABEL[key] ?? titleCase(key)}</span>
}

export function ProgressBar({ value, status }) {
  const width = Math.max(0, Math.min(100, Number(value) || 0))
  return (
    <div className="bar" title={`${width}%`}>
      <span className={status} style={{ width: `${width}%` }} />
    </div>
  )
}

/** Circular attendance indicator drawn with inline SVG (no external assets). */
export function ProgressRing({ value = 0, size = 132, stroke = 11, color = '#2563eb', caption }) {
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  const clamped = Math.max(0, Math.min(100, Number(value) || 0))
  const offset = circumference - (clamped / 100) * circumference

  return (
    <div className="ring-wrap">
      <div className="ring" style={{ width: size, height: size }}>
        <svg width={size} height={size} role="img" aria-label={`Attendance ${clamped}%`}>
          <circle
            cx={size / 2} cy={size / 2} r={radius}
            fill="none" stroke="#e2e8f0" strokeWidth={stroke}
          />
          <circle
            cx={size / 2} cy={size / 2} r={radius}
            fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round"
            strokeDasharray={circumference} strokeDashoffset={offset}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
            style={{ transition: 'stroke-dashoffset 0.6s ease' }}
          />
        </svg>
        <div className="ring-label">
          <div className="ring-value">{clamped.toFixed(1)}%</div>
          {caption && <div className="ring-caption">{caption}</div>}
        </div>
      </div>
    </div>
  )
}

export function SearchInput({ value, onChange, placeholder = 'Search…', label }) {
  return (
    <div className="field grow">
      {label && <label htmlFor={`search-${label}`}>{label}</label>}
      <div className="search-box">
        <Search size={15} />
        <input
          id={label ? `search-${label}` : undefined}
          className="input"
          type="search"
          value={value}
          placeholder={placeholder}
          onChange={(event) => onChange(event.target.value)}
          aria-label={label || placeholder}
        />
      </div>
    </div>
  )
}

export function Select({ label, value, onChange, options, placeholder = 'All', id }) {
  const selectId = id || `select-${label?.replace(/\s+/g, '-').toLowerCase()}`
  return (
    <div className="field">
      {label && <label htmlFor={selectId}>{label}</label>}
      <select
        id={selectId}
        className="select"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        {placeholder !== null && <option value="">{placeholder}</option>}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  )
}

export function Field({ label, required, error, hint, children, htmlFor }) {
  return (
    <div className="field">
      {label && (
        <label htmlFor={htmlFor}>
          {label} {required && <span className="req" aria-hidden="true">*</span>}
        </label>
      )}
      {children}
      {error && <div className="field-error">{error}</div>}
      {!error && hint && <div className="field-hint">{hint}</div>}
    </div>
  )
}

export function PageHeader({ title, subtitle, children }) {
  return (
    <header className="page-header">
      <div>
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {children && <div className="page-header-actions">{children}</div>}
    </header>
  )
}
