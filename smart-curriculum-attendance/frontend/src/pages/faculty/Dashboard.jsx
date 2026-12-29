import { Link, useNavigate } from 'react-router-dom'
import {
  Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import {
  BookOpen, CalendarDays, ClipboardCheck, ClipboardList, Megaphone, Plus, TrendingUp, Users,
} from 'lucide-react'
import { facultyApi } from '../../services/endpoints'
import { useApi } from '../../hooks/useApi'
import { Card, PageHeader, PlainCard, StatCard } from '../../components/UI'
import { EmptyState, ErrorState, LoadingCards } from '../../components/States'
import { useAuth } from '../../context/AuthContext'
import { formatDate, formatTime, titleCase } from '../../utils/format'

export default function FacultyDashboard() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const { data, loading, error, refetch } = useApi(() => facultyApi.dashboard(), [])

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

  const { counts, todays_sessions: todaysSessions, recent_sessions: recentSessions } = data

  return (
    <>
      <PageHeader
        title={`Good day, ${user?.full_name?.split(' ').slice(-1)[0] ?? 'Professor'}`}
        subtitle="Your classes, attendance and published content at a glance"
      >
        <button type="button" className="btn" onClick={() => navigate('/faculty/attendance')}>
          <ClipboardCheck size={15} /> Mark attendance
        </button>
      </PageHeader>

      <div className="grid cols-5 mb">
        <StatCard icon={Users} label="Assigned classes" value={counts.classes} hint="Active this term" />
        <StatCard icon={BookOpen} label="Assigned subjects" value={counts.subjects} tone="sky" />
        <StatCard icon={CalendarDays} label="Today's sessions" value={counts.todays_sessions} hint="Recorded today" tone="amber" />
        <StatCard icon={Users} label="Total students" value={counts.students} hint="Across your classes" />
        <StatCard
          icon={TrendingUp}
          label="Class attendance"
          value={`${counts.attendance_percentage}%`}
          hint="All your classes"
          tone={counts.attendance_percentage >= 75 ? 'green' : 'amber'}
        />
      </div>

      <div className="grid sidebar-split mb">
        <Card title="Attendance trend" subtitle="Weekly attendance percentage across your sessions">
          {data.attendance_trend.every((point) => point.sessions === 0) ? (
            <EmptyState title="No sessions in this period" message="Record attendance to build the trend." />
          ) : (
            <div style={{ width: '100%', height: 250 }}>
              <ResponsiveContainer>
                <BarChart data={data.attendance_trend} margin={{ top: 6, right: 10, bottom: 0, left: -20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} stroke="#94a3b8" />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} stroke="#94a3b8" />
                  <Tooltip
                    formatter={(value, name) => [name === 'percentage' ? `${value}%` : value, titleCase(name)]}
                    cursor={{ fill: '#f1f5f9' }}
                  />
                  <Bar dataKey="percentage" fill="#2563eb" radius={[5, 5, 0, 0]} maxBarSize={44} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card title="Quick actions">
          <div className="stack" style={{ gap: 9 }}>
            <Link className="btn block" to="/faculty/attendance">
              <ClipboardCheck size={15} /> Mark attendance
            </Link>
            <Link className="btn secondary block" to="/faculty/assignments">
              <Plus size={15} /> Add assignment
            </Link>
            <Link className="btn secondary block" to="/faculty/activities">
              <Plus size={15} /> Add activity
            </Link>
            <Link className="btn secondary block" to="/faculty/updates">
              <Megaphone size={15} /> Post academic update
            </Link>
            <Link className="btn ghost block" to="/faculty/reports">
              View reports
            </Link>
          </div>
        </Card>
      </div>

      <div className="grid cols-2 mb">
        <PlainCard
          title="Today's sessions"
          subtitle={formatDate(new Date())}
          actions={<Link className="btn ghost sm" to="/faculty/history">All sessions</Link>}
        >
          {todaysSessions.length === 0 ? (
            <EmptyState
              title="No sessions recorded today"
              message="Create an attendance session to get started."
              icon={CalendarDays}
              action={
                <Link className="btn sm" to="/faculty/attendance">
                  <ClipboardCheck size={14} /> Mark attendance
                </Link>
              }
            />
          ) : (
            <div className="card-body">
              {todaysSessions.map((session) => (
                <div className="list-row" key={session.id}>
                  <div className="grow">
                    <div className="list-title">{session.subject_name}</div>
                    <div className="list-meta">
                      {session.class_name} · {formatTime(session.start_time)} – {formatTime(session.end_time)}
                    </div>
                  </div>
                  <Link className="btn secondary sm" to={`/faculty/attendance?session=${session.id}`}>
                    Open
                  </Link>
                </div>
              ))}
            </div>
          )}
        </PlainCard>

        <PlainCard
          title="Recent attendance"
          actions={<Link className="btn ghost sm" to="/faculty/history">History</Link>}
        >
          {recentSessions.length === 0 ? (
            <EmptyState title="No attendance recorded yet" message="Your recorded sessions will appear here." />
          ) : (
            <div className="card-body">
              {recentSessions.map((session) => (
                <div className="list-row" key={session.id}>
                  <div className="grow">
                    <div className="list-title truncate">{session.subject_name}</div>
                    <div className="list-meta">
                      {session.class_name} · {formatDate(session.session_date)}
                    </div>
                  </div>
                  <span className="badge present">{session.present_count ?? 0} present</span>
                  <span className="badge absent">{session.absent_count ?? 0} absent</span>
                </div>
              ))}
            </div>
          )}
        </PlainCard>
      </div>

      <div className="grid cols-2">
        <PlainCard
          title="Upcoming assignments"
          actions={<Link className="btn ghost sm" to="/faculty/assignments">Manage</Link>}
        >
          {data.upcoming_assignments.length === 0 ? (
            <EmptyState title="No upcoming assignments" message="Create one from the Assignments page." icon={ClipboardList} />
          ) : (
            <div className="card-body">
              {data.upcoming_assignments.map((item) => (
                <div className="list-row" key={item.id}>
                  <div className="grow">
                    <div className="list-title truncate">{item.title}</div>
                    <div className="list-meta">{item.subject_name} · {item.class_name}</div>
                  </div>
                  <span className={`badge ${item.status}`}>{formatDate(item.due_date)}</span>
                </div>
              ))}
            </div>
          )}
        </PlainCard>

        <PlainCard
          title="Recent activities"
          actions={<Link className="btn ghost sm" to="/faculty/activities">Manage</Link>}
        >
          {data.recent_activities.length === 0 ? (
            <EmptyState title="No activities yet" message="Add lectures, labs, seminars and assessments." icon={CalendarDays} />
          ) : (
            <div className="card-body">
              {data.recent_activities.map((item) => (
                <div className="list-row" key={item.id}>
                  <div className="grow">
                    <div className="list-title truncate">{item.title}</div>
                    <div className="list-meta">{item.subject_name} · {formatDate(item.activity_date)}</div>
                  </div>
                  <span className="badge">{titleCase(item.activity_type)}</span>
                </div>
              ))}
            </div>
          )}
        </PlainCard>
      </div>
    </>
  )
}
