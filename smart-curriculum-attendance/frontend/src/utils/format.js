/** Shared formatting and presentation helpers. */

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function formatDate(value, { withYear = true } = {}) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  const day = String(date.getDate()).padStart(2, '0')
  return withYear
    ? `${day} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`
    : `${day} ${MONTHS[date.getMonth()]}`
}

export function formatDateTime(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return `${formatDate(value)}, ${date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  })}`
}

export function formatTime(value) {
  if (!value) return '—'
  const [hours, minutes] = String(value).split(':')
  const hourNumber = Number(hours)
  const suffix = hourNumber >= 12 ? 'PM' : 'AM'
  const display = hourNumber % 12 === 0 ? 12 : hourNumber % 12
  return `${display}:${minutes} ${suffix}`
}

export function relativeTime(value) {
  if (!value) return ''
  const then = new Date(value).getTime()
  const seconds = Math.round((Date.now() - then) / 1000)
  if (Number.isNaN(seconds)) return ''
  if (seconds < 60) return 'just now'
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`
  if (seconds < 604800) return `${Math.floor(seconds / 86400)}d ago`
  return formatDate(value, { withYear: false })
}

export function todayISO() {
  const now = new Date()
  const offset = now.getTimezoneOffset()
  return new Date(now.getTime() - offset * 60000).toISOString().slice(0, 10)
}

export function initials(name) {
  if (!name) return '?'
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('')
}

export const STATUS_LABEL = {
  safe: 'Safe',
  warning: 'Warning',
  critical: 'Critical',
  no_data: 'No data',
}

export const ATTENDANCE_LABEL = {
  present: 'Present',
  absent: 'Absent',
  late: 'Late',
  excused: 'Excused',
}

export const ASSIGNMENT_LABEL = {
  upcoming: 'Upcoming',
  due_soon: 'Due soon',
  overdue: 'Overdue',
}

export const ACTIVITY_TYPES = [
  'lecture', 'laboratory', 'seminar', 'workshop',
  'project', 'assessment', 'event', 'other',
]

export const PRIORITIES = ['low', 'normal', 'high', 'urgent']

export function titleCase(value) {
  if (!value) return ''
  return String(value).replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

/** Colour used by charts and bars for an attendance percentage. */
export function percentageColor(percentage, thresholds = { safe: 75, warning: 65 }) {
  if (percentage >= thresholds.safe) return '#059669'
  if (percentage >= thresholds.warning) return '#f59e0b'
  return '#dc2626'
}

export function statusFor(percentage, thresholds = { safe: 75, warning: 65 }, hasData = true) {
  if (!hasData) return 'no_data'
  if (percentage >= thresholds.safe) return 'safe'
  if (percentage >= thresholds.warning) return 'warning'
  return 'critical'
}

export function assignmentDueLabel(item) {
  const days = item.days_remaining
  if (days === null || days === undefined) return formatDate(item.due_date)
  if (days < 0) return `${Math.abs(days)} day${Math.abs(days) === 1 ? '' : 's'} overdue`
  if (days === 0) return 'Due today'
  if (days === 1) return 'Due tomorrow'
  return `Due in ${days} days`
}

/** Small client-side sorter used by data tables. */
export function sortRows(rows, key, direction) {
  if (!key) return rows
  const factor = direction === 'desc' ? -1 : 1
  return [...rows].sort((a, b) => {
    const left = a[key]
    const right = b[key]
    if (typeof left === 'number' && typeof right === 'number') return (left - right) * factor
    return String(left ?? '').localeCompare(String(right ?? ''), undefined, { numeric: true }) * factor
  })
}
