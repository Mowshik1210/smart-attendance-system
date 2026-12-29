import {
  Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import { Link } from 'react-router-dom'
import {
  AlertTriangle, BookOpen, Building2, ClipboardCheck, GraduationCap, TrendingUp, UserCog, Users,
} from 'lucide-react'
import { adminApi } from '../../services/endpoints'
import { useApi } from '../../hooks/useApi'
import { Card, PageHeader, PlainCard, StatCard } from '../../components/UI'
import { EmptyState, ErrorState, LoadingCards } from '../../components/States'
import { formatDateTime, percentageColor } from '../../utils/format'

export default function AdminDashboard() {
  const { data, loading, error, refetch } = useApi(() => adminApi.dashboard(), [])
  const audit = useApi(() => adminApi.auditLogs({ limit: 8 }), [])

  if (loading) {
    return (
      <>
        <PageHeader title="Loading institution analytics…" />
        <LoadingCards count={6} />
      </>
    )
  }
  if (error) return <ErrorState message={error} onRetry={refetch} />
  if (!data) return null

  const { counts, thresholds } = data
  const classChart = data.class_attendance.filter((item) => item.records > 0)
  const subjectChart = data.subject_attendance
  const deptChart = data.department_attendance.filter((item) => item.records > 0)

  return (
    <>
      <PageHeader
        title="Institution Dashboard"
        subtitle="Live analytics computed from attendance records in the database"
      >
        <Link className="btn secondary" to="/admin/reports">Attendance reports</Link>
      </PageHeader>

      <div className="grid cols-4 mb">
        <StatCard icon={GraduationCap} label="Total students" value={counts.students} hint={`${counts.classes} classes`} />
        <StatCard icon={UserCog} label="Total faculty" value={counts.faculty} tone="sky" />
        <StatCard icon={Building2} label="Departments" value={counts.departments} />
        <StatCard icon={BookOpen} label="Subjects" value={counts.subjects} tone="sky" />
        <StatCard
          icon={TrendingUp} label="Average attendance" value={`${counts.average_attendance}%`}
          hint={`Safe at ${thresholds.safe}%`}
          tone={counts.average_attendance >= thresholds.safe ? 'green' : 'amber'}
        />
        <StatCard
          icon={AlertTriangle} label="Below threshold" value={counts.below_threshold}
          hint={`Under ${thresholds.safe}%`} tone={counts.below_threshold > 0 ? 'red' : 'green'}
        />
        <StatCard icon={ClipboardCheck} label="Attendance sessions" value={counts.sessions} />
        <StatCard icon={Users} label="Assignments / activities" value={`${counts.assignments} / ${counts.activities}`} />
      </div>

      <div className="grid cols-2 mb">
        <Card title="Department attendance" subtitle="Average percentage per department">
          {deptChart.length === 0 ? (
            <EmptyState title="No attendance data" message="Attendance has not been recorded yet." />
          ) : (
            <div style={{ width: '100%', height: 250 }}>
              <ResponsiveContainer>
                <BarChart data={deptChart} margin={{ top: 5, right: 10, bottom: 0, left: -20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} stroke="#94a3b8" />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} stroke="#94a3b8" />
                  <Tooltip formatter={(value) => [`${value}%`, 'Attendance']} cursor={{ fill: '#f1f5f9' }} />
                  <Bar dataKey="percentage" radius={[5, 5, 0, 0]} maxBarSize={56}>
                    {deptChart.map((entry) => (
                      <Cell key={entry.label} fill={percentageColor(entry.percentage, thresholds)} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card title="Class attendance" subtitle="Average percentage per class">
          {classChart.length === 0 ? (
            <EmptyState title="No attendance data" message="Attendance has not been recorded yet." />
          ) : (
            <div style={{ width: '100%', height: 250 }}>
              <ResponsiveContainer>
                <BarChart data={classChart} margin={{ top: 5, right: 10, bottom: 0, left: -20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} stroke="#94a3b8" />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} stroke="#94a3b8" />
                  <Tooltip formatter={(value) => [`${value}%`, 'Attendance']} cursor={{ fill: '#f1f5f9' }} />
                  <Bar dataKey="percentage" radius={[5, 5, 0, 0]} maxBarSize={56}>
                    {classChart.map((entry) => (
                      <Cell key={entry.label} fill={percentageColor(entry.percentage, thresholds)} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
      </div>

      <div className="grid cols-2 mb">
        <Card title="Subject attendance" subtitle="Average percentage per subject">
          {subjectChart.length === 0 ? (
            <EmptyState title="No subject data" message="Attendance has not been recorded yet." />
          ) : (
            <div style={{ width: '100%', height: 260 }}>
              <ResponsiveContainer>
                <BarChart data={subjectChart} margin={{ top: 5, right: 10, bottom: 0, left: -20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 10 }} stroke="#94a3b8" />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} stroke="#94a3b8" />
                  <Tooltip
                    formatter={(value) => [`${value}%`, 'Attendance']}
                    labelFormatter={(label) =>
                      subjectChart.find((item) => item.label === label)?.name ?? label
                    }
                    cursor={{ fill: '#f1f5f9' }}
                  />
                  <Bar dataKey="percentage" radius={[5, 5, 0, 0]} maxBarSize={46}>
                    {subjectChart.map((entry) => (
                      <Cell key={entry.label} fill={percentageColor(entry.percentage, thresholds)} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card title="Monthly attendance trend" subtitle="Institution-wide, last six months">
          <div style={{ width: '100%', height: 260 }}>
            <ResponsiveContainer>
              <LineChart data={data.monthly_trend} margin={{ top: 6, right: 12, bottom: 0, left: -20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} stroke="#94a3b8" />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} stroke="#94a3b8" />
                <Tooltip formatter={(value) => [`${value}%`, 'Attendance']} />
                <Line type="monotone" dataKey="percentage" stroke="#2563eb" strokeWidth={2.4}
                  dot={{ r: 3 }} activeDot={{ r: 5 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <PlainCard
        title="Recent activity log"
        subtitle="Audit trail of important actions"
        actions={<Link className="btn ghost sm" to="/admin/settings">System settings</Link>}
      >
        {audit.loading ? (
          <div className="card-body small muted">Loading audit entries…</div>
        ) : (audit.data?.length ?? 0) === 0 ? (
          <EmptyState title="No audit entries yet" message="Important actions will be logged here." />
        ) : (
          <div className="table-wrap">
            <table className="data responsive">
              <thead>
                <tr>
                  <th>When</th>
                  <th>User</th>
                  <th>Action</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {(audit.data ?? []).map((log) => (
                  <tr key={log.id}>
                    <td data-label="When" className="nowrap xsmall">{formatDateTime(log.created_at)}</td>
                    <td data-label="User">{log.user_name ?? 'System'}</td>
                    <td data-label="Action"><span className="badge">{log.action.replace(/_/g, ' ')}</span></td>
                    <td data-label="Details" className="small muted">{log.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </PlainCard>
    </>
  )
}
