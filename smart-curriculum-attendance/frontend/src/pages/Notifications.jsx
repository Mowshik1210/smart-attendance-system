import { useState } from 'react'
import { Bell, CheckCheck, Trash2 } from 'lucide-react'
import { notificationApi } from '../services/endpoints'
import { useApi } from '../hooks/useApi'
import { readError } from '../services/api'
import { PageHeader, PlainCard } from '../components/UI'
import { AsyncSection } from '../components/States'
import { useToast } from '../context/ToastContext'
import { relativeTime, titleCase } from '../utils/format'

export default function Notifications() {
  const [unreadOnly, setUnreadOnly] = useState(false)
  const { data, loading, error, refetch, setData } = useApi(
    () => notificationApi.list({ unread_only: unreadOnly, limit: 100 }),
    [unreadOnly],
  )
  const [busy, setBusy] = useState(false)
  const toast = useToast()

  const items = data ?? []
  const unreadCount = items.filter((item) => !item.is_read).length

  const markOne = async (item) => {
    if (item.is_read) return
    try {
      await notificationApi.markRead(item.id)
      setData((current) =>
        (current ?? []).map((entry) => (entry.id === item.id ? { ...entry, is_read: true } : entry)),
      )
    } catch (err) {
      toast.error('Could not update', readError(err))
    }
  }

  const markAll = async () => {
    setBusy(true)
    try {
      const { data: result } = await notificationApi.markAllRead()
      toast.success('All caught up', result.detail)
      refetch()
    } catch (err) {
      toast.error('Could not update', readError(err))
    } finally {
      setBusy(false)
    }
  }

  const remove = async (item) => {
    try {
      await notificationApi.remove(item.id)
      setData((current) => (current ?? []).filter((entry) => entry.id !== item.id))
      toast.success('Notification deleted')
    } catch (err) {
      toast.error('Could not delete', readError(err))
    }
  }

  return (
    <>
      <PageHeader title="Notifications" subtitle="Everything that needs your attention, in one place">
        <button
          type="button"
          className={`btn ${unreadOnly ? '' : 'secondary'}`}
          onClick={() => setUnreadOnly((value) => !value)}
        >
          {unreadOnly ? 'Showing unread' : 'Show unread only'}
        </button>
        <button type="button" className="btn secondary" onClick={markAll} disabled={busy || unreadCount === 0}>
          {busy ? <span className="spinner dark" /> : <CheckCheck size={15} />} Mark all read
        </button>
      </PageHeader>

      <PlainCard
        title={`${items.length} notification${items.length === 1 ? '' : 's'}`}
        subtitle={unreadCount > 0 ? `${unreadCount} unread` : 'No unread notifications'}
      >
        <AsyncSection
          loading={loading}
          error={error}
          onRetry={refetch}
          isEmpty={items.length === 0}
          emptyTitle={unreadOnly ? 'No unread notifications.' : 'No notifications yet.'}
          emptyMessage="Alerts about assignments, activities, updates and attendance appear here."
          emptyIcon={Bell}
        >
          <div>
            {items.map((item) => (
              <div
                key={item.id}
                className={`notification-item ${item.is_read ? '' : 'unread'}`}
                style={{ cursor: 'default' }}
              >
                {!item.is_read && <span className="notification-dot" />}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="flex-center flex-wrap">
                    <span className="notification-title">{item.title}</span>
                    <span className="badge">{titleCase(item.notification_type)}</span>
                  </div>
                  <div className="notification-message">{item.message}</div>
                  <div className="notification-time">{relativeTime(item.created_at)}</div>
                </div>
                <div className="btn-group">
                  {!item.is_read && (
                    <button type="button" className="btn ghost sm" onClick={() => markOne(item)}>
                      Mark read
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn ghost sm"
                    onClick={() => remove(item)}
                    aria-label={`Delete notification ${item.title}`}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </AsyncSection>
      </PlainCard>
    </>
  )
}
