import { AlertCircle, Inbox, RefreshCw } from 'lucide-react'

/** Skeleton placeholder shown while data loads. */
export function Loading({ rows = 4, label = 'Loading…' }) {
  return (
    <div className="card-body" role="status" aria-live="polite">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }).map((_, index) => (
        <div
          key={index}
          className="skeleton skeleton-row"
          style={{ width: `${100 - index * 9}%` }}
        />
      ))}
    </div>
  )
}

export function LoadingCards({ count = 4 }) {
  return (
    <div className="grid cols-4">
      {Array.from({ length: count }).map((_, index) => (
        <div key={index} className="skeleton" style={{ height: 84, borderRadius: 12 }} />
      ))}
    </div>
  )
}

/** Friendly empty state — never leave a blank screen. */
export function EmptyState({ title = 'Nothing here yet', message, icon: Icon = Inbox, action }) {
  return (
    <div className="state-block">
      <div className="state-icon">
        <Icon size={22} />
      </div>
      <h4>{title}</h4>
      {message && <p>{message}</p>}
      {action}
    </div>
  )
}

/** Error state with a retry affordance. */
export function ErrorState({ message = 'We could not load this information.', onRetry }) {
  return (
    <div className="state-block error">
      <div className="state-icon">
        <AlertCircle size={22} />
      </div>
      <h4>Unable to load</h4>
      <p>{message}</p>
      {onRetry && (
        <button type="button" className="btn secondary sm" onClick={onRetry}>
          <RefreshCw size={14} /> Try again
        </button>
      )}
    </div>
  )
}

/**
 * Renders the correct state for an async screen section:
 * loading -> error -> empty -> content.
 */
export function AsyncSection({
  loading,
  error,
  onRetry,
  isEmpty,
  emptyTitle,
  emptyMessage,
  emptyIcon,
  skeletonRows = 4,
  children,
}) {
  if (loading) return <Loading rows={skeletonRows} />
  if (error) return <ErrorState message={error} onRetry={onRetry} />
  if (isEmpty) return <EmptyState title={emptyTitle} message={emptyMessage} icon={emptyIcon} />
  return children
}
