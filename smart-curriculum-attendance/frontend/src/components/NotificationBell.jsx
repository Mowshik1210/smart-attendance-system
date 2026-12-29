import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bell, CheckCheck } from 'lucide-react'
import { notificationApi } from '../services/endpoints'
import { relativeTime } from '../utils/format'
import { readError } from '../services/api'

/** Bell icon with unread count and a dropdown of recent notifications. */
export default function NotificationBell({ basePath }) {
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState([])
  const [unread, setUnread] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const containerRef = useRef(null)
  const navigate = useNavigate()

  const loadCount = async () => {
    try {
      const { data } = await notificationApi.unreadCount()
      setUnread(data.unread)
    } catch {
      // A failed poll must not disturb the page.
    }
  }

  useEffect(() => {
    loadCount()
    const timer = setInterval(loadCount, 30000)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    const onClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) setOpen(false)
    }
    document.addEventListener('mousedown', onClickOutside)
    return () => document.removeEventListener('mousedown', onClickOutside)
  }, [])

  const toggle = async () => {
    const next = !open
    setOpen(next)
    if (!next) return
    setLoading(true)
    setError(null)
    try {
      const { data } = await notificationApi.list({ limit: 8 })
      setItems(data)
    } catch (err) {
      setError(readError(err))
    } finally {
      setLoading(false)
    }
  }

  const openItem = async (item) => {
    if (!item.is_read) {
      try {
        await notificationApi.markRead(item.id)
        setItems((current) =>
          current.map((entry) => (entry.id === item.id ? { ...entry, is_read: true } : entry)),
        )
        setUnread((count) => Math.max(0, count - 1))
      } catch {
        // Ignore: the list page can still mark it read.
      }
    }
    setOpen(false)
    navigate(item.link || `${basePath}/notifications`)
  }

  const markAll = async () => {
    try {
      await notificationApi.markAllRead()
      setItems((current) => current.map((entry) => ({ ...entry, is_read: true })))
      setUnread(0)
    } catch {
      setError('Could not mark notifications as read.')
    }
  }

  return (
    <div style={{ position: 'relative' }} ref={containerRef}>
      <button
        type="button"
        className="bell-btn"
        onClick={toggle}
        aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}
        aria-expanded={open}
      >
        <Bell size={19} />
        {unread > 0 && <span className="bell-count">{unread > 99 ? '99+' : unread}</span>}
      </button>

      {open && (
        <div className="dropdown">
          <div className="dropdown-header">
            <strong className="small">Notifications</strong>
            <div className="spacer" style={{ flex: 1 }} />
            {unread > 0 && (
              <button type="button" className="btn ghost sm" onClick={markAll}>
                <CheckCheck size={14} /> Mark all read
              </button>
            )}
          </div>
          <div className="dropdown-list">
            {loading && <div className="card-body small muted">Loading notifications…</div>}
            {error && <div className="card-body small" style={{ color: 'var(--crit)' }}>{error}</div>}
            {!loading && !error && items.length === 0 && (
              <div className="card-body small muted">You have no notifications yet.</div>
            )}
            {!loading &&
              !error &&
              items.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  className={`notification-item ${item.is_read ? '' : 'unread'}`}
                  onClick={() => openItem(item)}
                >
                  {!item.is_read && <span className="notification-dot" />}
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span className="notification-title">{item.title}</span>
                    <span className="notification-message" style={{ display: 'block' }}>
                      {item.message}
                    </span>
                    <span className="notification-time" style={{ display: 'block' }}>
                      {relativeTime(item.created_at)}
                    </span>
                  </span>
                </button>
              ))}
          </div>
          <div className="dropdown-header" style={{ borderTop: '1px solid var(--ink-200)', borderBottom: 'none' }}>
            <button
              type="button"
              className="btn ghost sm block"
              onClick={() => {
                setOpen(false)
                navigate(`${basePath}/notifications`)
              }}
            >
              View all notifications
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
