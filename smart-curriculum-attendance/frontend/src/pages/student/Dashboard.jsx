import { Link } from 'react-router-dom'
import {
  ArrowRight, Bell, BookOpenCheck, CalendarDays, ClipboardList, Megaphone, TrendingUp,
} from 'lucide-react'
import { studentApi } from '../../services/endpoints'
import { useApi } from '../../hooks/useApi'
import { Card, PlainCard, ProgressBar, ProgressRing, StatCard, StatusBadge, PageHeader } from '../../components/UI'
import { EmptyState, ErrorState, LoadingCards } from '../../components/States'
import { useAuth } from '../../context/AuthContext'
import {
  ATTENDANCE_LABEL, assignmentDueLabel, formatDate, percentageColor, titleCase,
} from '../../utils/format'

export default function StudentDashboard() {
  const { user } = useAuth()
  const { data, loading, error, refetch } = useApi(() => studentApi.dashboard(), [])

  if (loading) {
    return (
      <>
        <PageHeader title="Loading your dashboard…" />
        <LoadingCards count={5} />
      </>
    )
  }
  if (error) return <ErrorState message={error} onRetry={refetch} />
  if (!data) return null

  const { profile, attendance, subjects, counts, upcoming_assignments: assignments } = data
  const thresholds = attendance.thresholds || { safe: 75, warning: 65 }
  const ringColor = percentageColor(attendance.percentage, thresholds)

  return (
    <>
      <PageHeader
        title={`Welcome back, ${user?.full_name?.split(' ')[0] ?? 'Student'}`}
        subtitle={[profile.roll_number, profile.class_name, profile.department_name]
          .filter(Boolean)
          .join(' • ')}
      />

      {attendance.status === 'critical' && attendance.total > 0 && (
        <div className="alert error">
          <span>
            Your overall attendance is <strong>{attendance.percentage}%</strong>, below the{' '}
            {thresholds.warning}% critical line. Please contact your mentor immediately.
          </span>
        </div>
      )}
      {attendance.status === 'warning' && (
        <div className="alert warning">
          <span>
            Your attendance is <strong>{attendance.percentage}%</strong>. Stay above{' '}
            {thresholds.safe}% to remain in the safe range.
          </span>
        </div>
      )}

      <div className="grid cols-5 mb">
        <StatCard
          icon={BookOpenCheck}
          label="Overall attendance"
          value={`${attendance.percentage}%`}
          hint={titleCase(attendance.status)}
          tone={attendance.status === 'safe' ? 'green' : attendance.status === 'warning' ? 'amber' : 'red'}
        />
        <StatCard
          icon={TrendingUp}
          label="Classes attended"
          value={`${attendance.present + attendance.late}/${attendance.total}`}
          hint={`${attendance.absent} absent · ${attendance.excused} excused`}
          tone="sky"
        />
        <StatCard
          icon={ClipboardList}
          label="Assignments"
          value={counts.assignments}
          hint={`${counts.pending_assignments} still open`}
        />
        <StatCard icon={CalendarDays} label="Activities" value={counts.activities} hint="Recent entries" />
        <StatCard
          icon={Bell}
          label="Unread notifications"
          value={counts.unread_notifications}
          hint="In your inbox"
          tone={counts.unread_notifications > 0 ? 'amber' : ''}
        />
      </div>

      <div className="grid sidebar-split mb">
        <PlainCard
          title="Subject-wise attendance"
          subtitle={`Safe at ${thresholds.safe}% · Warning below ${thresholds.safe}% · Critical below ${thresholds.warning}%`}
          actions={
            <Link className="btn secondary sm" to="/student/attendance">
              View details <ArrowRight size={14} />
            </Link>
          }
        >
          {subjects.length === 0 ? (
            <EmptyState
              title="No attendance recorded yet"
              message="Once your faculty marks attendance, your subject-wise breakdown appears here."
            />
          ) : (
            <div className="card-body">
              {subjects.map((subject) => (
                <div className="attendance-row" key={subject.subject_id}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="list-title truncate">{subject.subject_name}</div>
                    <div className="list-meta">
                      {subject.subject_code} · {subject.present + subject.late}/{subject.total} attended
                    </div>
                  </div>
                  <div style={{ width: 110 }}>
                    <ProgressBar value={subject.percentage} status={subject.status} />
                  </div>
                  <strong className="small nowrap" style={{ width: 56, textAlign: 'right' }}>
                    {subject.percentage}%
                  </strong>
                  <StatusBadge status={subject.status} />
                </div>
              ))}
            </div>
          )}
        </PlainCard>

        <Card title="Overall attendance">
          <div className="flex-center" style={{ justifyContent: 'center', padding: '10px 0 16px' }}>
            <ProgressRing
              value={attendance.percentage}
              color={ringColor}
              caption={`${attendance.total} classes`}
            />
          </div>
          <div className="center" style={{ marginBottom: 14 }}>
            <StatusBadge status={attendance.status} />
          </div>
          <div className="grid cols-2" style={{ gap: 8 }}>
            <Metric label="Present" value={attendance.present} tone="var(--safe)" />
            <Metric label="Absent" value={attendance.absent} tone="var(--crit)" />
            <Metric label="Late" value={attendance.late} tone="#b45309" />
            <Metric label="Excused" value={attendance.excused} tone="var(--info)" />
          </div>
          <div className="xsmall muted mt">
            Last 7 days: <strong>{attendance.weekly_percentage}%</strong>
          </div>
        </Card>
      </div>

      <div className="grid cols-2 mb">
        <PlainCard
          title="Upcoming assignments"
          actions={<Link className="btn ghost sm" to="/student/assignments">View all</Link>}
        >
          {assignments.length === 0 ? (
            <EmptyState title="No upcoming assignments" message="You are all caught up." icon={ClipboardList} />
          ) : (
            <div className="card-body">
              {assignments.map((item) => (
                <div className="list-row" key={item.id}>
                  <div className="grow">
                    <div className="list-title truncate">{item.title}</div>
                    <div className="list-meta">
                      {item.subject_name} · {formatDate(item.due_date)}
                    </div>
                  </div>
                  <span className={`badge ${item.status}`}>{assignmentDueLabel(item)}</span>
                </div>
              ))}
            </div>
          )}
        </PlainCard>

        <PlainCard
          title="Recent attendance"
          actions={<Link className="btn ghost sm" to="/student/attendance">History</Link>}
        >
          {data.recent_attendance.length === 0 ? (
            <EmptyState title="No attendance history" message="Your recent classes will appear here." />
          ) : (
            <div className="card-body">
              {data.recent_attendance.slice(0, 6).map((row) => (
                <div className="list-row" key={row.session_id}>
                  <div className="grow">
                    <div className="list-title truncate">{row.subject_name}</div>
                    <div className="list-meta">
                      {formatDate(row.session_date)} {row.topic ? `· ${row.topic}` : ''}
                    </div>
                  </div>
                  <span className={`badge ${row.status}`}>{ATTENDANCE_LABEL[row.status]}</span>
                </div>
              ))}
            </div>
          )}
        </PlainCard>
      </div>

      <div className="grid cols-2">
        <PlainCard
          title="Latest activities"
          actions={<Link className="btn ghost sm" to="/student/activities">View all</Link>}
        >
          {data.recent_activities.length === 0 ? (
            <EmptyState title="No activities yet" message="Curriculum activities will appear here." icon={CalendarDays} />
          ) : (
            <div className="card-body">
              {data.recent_activities.map((item) => (
                <div className="list-row" key={item.id}>
                  <div className="grow">
                    <div className="list-title truncate">{item.title}</div>
                    <div className="list-meta">
                      {formatDate(item.activity_date)} · {item.subject_name}
                    </div>
                  </div>
                  <span className="badge">{titleCase(item.activity_type)}</span>
                </div>
              ))}
            </div>
          )}
        </PlainCard>

        <PlainCard
          title="Academic updates"
          actions={<Link className="btn ghost sm" to="/student/updates">View all</Link>}
        >
          {data.recent_updates.length === 0 ? (
            <EmptyState title="No updates" message="Announcements from your department appear here." icon={Megaphone} />
          ) : (
            <div className="card-body">
              {data.recent_updates.map((item) => (
                <div className={`update-item ${item.priority}`} key={item.id}>
                  <div className="flex-between">
                    <strong className="small">{item.title}</strong>
                    <span className={`badge ${item.priority}`}>{titleCase(item.priority)}</span>
                  </div>
                  <p className="xsmall muted" style={{ marginTop: 4 }}>
                    {item.content.length > 130 ? `${item.content.slice(0, 130)}…` : item.content}
                  </p>
                </div>
              ))}
            </div>
          )}
        </PlainCard>
      </div>
    </>
  )
}

function Metric({ label, value, tone }) {
  return (
    <div style={{ background: 'var(--ink-50)', borderRadius: 8, padding: '8px 10px' }}>
      <div className="xsmall muted">{label}</div>
      <div style={{ fontWeight: 700, color: tone }}>{value}</div>
    </div>
  )
}
