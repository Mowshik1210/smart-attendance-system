import { useMemo } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import {
  CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import { studentApi } from '../../services/endpoints'
import { useApi } from '../../hooks/useApi'
import { PageHeader, PlainCard, ProgressRing, StatCard, StatusBadge, Card } from '../../components/UI'
import { AsyncSection, ErrorState, Loading } from '../../components/States'
import { ATTENDANCE_LABEL, formatDate, formatTime, percentageColor } from '../../utils/format'

export default function StudentAttendanceDetail() {
  const { subjectId } = useParams()
  const numericId = Number(subjectId)

  const summary = useApi(() => studentApi.attendance(), [])
  const history = useApi(
    () => studentApi.attendanceHistory({ subject_id: numericId, limit: 200 }),
    [numericId],
  )

  const subject = summary.data?.subjects.find((item) => item.subject_id === numericId)
  const thresholds = summary.data?.thresholds ?? { safe: 75, warning: 65 }

  // Running attendance percentage over time, oldest first.
  const trend = useMemo(() => {
    const rows = [...(history.data ?? [])].reverse()
    let attended = 0
    let applicable = 0
    return rows.map((row) => {
      if (row.status !== 'excused') {
        applicable += 1
        if (row.status === 'present' || row.status === 'late') attended += 1
      }
      return {
        date: formatDate(row.session_date, { withYear: false }),
        percentage: applicable ? Number(((attended / applicable) * 100).toFixed(1)) : 0,
      }
    })
  }, [history.data])

  if (summary.loading) return <Loading rows={6} />
  if (summary.error) return <ErrorState message={summary.error} onRetry={summary.refetch} />
  if (!subject) {
    return (
      <>
        <PageHeader title="Subject not found" subtitle="This subject has no attendance recorded for you." />
        <Link className="btn secondary" to="/student/attendance">
          <ArrowLeft size={15} /> Back to my attendance
        </Link>
      </>
    )
  }

  return (
    <>
      <PageHeader title={subject.subject_name} subtitle={`${subject.subject_code} · attendance history`}>
        <Link className="btn secondary" to="/student/attendance">
          <ArrowLeft size={15} /> Back
        </Link>
      </PageHeader>

      <div className="grid cols-4 mb">
        <StatCard label="Attendance" value={`${subject.percentage}%`} hint={subject.status.toUpperCase()}
          tone={subject.status === 'safe' ? 'green' : subject.status === 'warning' ? 'amber' : 'red'} />
        <StatCard label="Total classes" value={subject.total} hint="Excused excluded" />
        <StatCard label="Attended" value={subject.present + subject.late} hint={`${subject.late} late`} tone="green" />
        <StatCard label="Absent" value={subject.absent} hint={`${subject.excused} excused`} tone="red" />
      </div>

      <div className="grid sidebar-split mb">
        <Card title="Attendance trend" subtitle="Cumulative percentage after each class">
          {trend.length < 2 ? (
            <p className="small muted">Not enough sessions yet to draw a trend.</p>
          ) : (
            <div style={{ width: '100%', height: 240 }}>
              <ResponsiveContainer>
                <LineChart data={trend} margin={{ top: 6, right: 12, bottom: 0, left: -18 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} stroke="#94a3b8" />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} stroke="#94a3b8" />
                  <Tooltip formatter={(value) => [`${value}%`, 'Attendance']} />
                  <Line
                    type="monotone" dataKey="percentage" strokeWidth={2.2}
                    stroke={percentageColor(subject.percentage, thresholds)} dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card title="Current standing">
          <div className="flex-center" style={{ justifyContent: 'center', padding: '4px 0 12px' }}>
            <ProgressRing
              value={subject.percentage}
              color={percentageColor(subject.percentage, thresholds)}
              caption={`${subject.total} classes`}
            />
          </div>
          <div className="center"><StatusBadge status={subject.status} /></div>
        </Card>
      </div>

      <PlainCard title="Class-by-class history" subtitle={`${history.data?.length ?? 0} recorded periods`}>
        <AsyncSection
          loading={history.loading}
          error={history.error}
          onRetry={history.refetch}
          isEmpty={(history.data?.length ?? 0) === 0}
          emptyTitle="No sessions recorded"
          emptyMessage="Attendance for this subject has not been marked yet."
        >
          <div className="table-wrap">
            <table className="data responsive">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Time</th>
                  <th>Topic</th>
                  <th>Faculty</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {(history.data ?? []).map((row) => (
                  <tr key={row.session_id}>
                    <td data-label="Date">{formatDate(row.session_date)}</td>
                    <td data-label="Time" className="nowrap">
                      {formatTime(row.start_time)} – {formatTime(row.end_time)}
                    </td>
                    <td data-label="Topic">{row.topic || '—'}</td>
                    <td data-label="Faculty">{row.faculty_name || '—'}</td>
                    <td data-label="Status">
                      <span className={`badge ${row.status}`}>{ATTENDANCE_LABEL[row.status]}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </AsyncSection>
      </PlainCard>
    </>
  )
}
