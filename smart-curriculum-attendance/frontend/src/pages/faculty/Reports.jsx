import { useMemo, useState } from 'react'
import {
  Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import { Download, FileBarChart, FileText } from 'lucide-react'
import { facultyApi, reportApi } from '../../services/endpoints'
import { useApi } from '../../hooks/useApi'
import { downloadFile, readError } from '../../services/api'
import {
  Card, Field, PageHeader, PlainCard, ProgressBar, Select, StatCard, StatusBadge,
} from '../../components/UI'
import { AsyncSection, EmptyState } from '../../components/States'
import { useToast } from '../../context/ToastContext'
import { percentageColor } from '../../utils/format'

export default function FacultyReports() {
  const toast = useToast()
  const [classId, setClassId] = useState('')
  const [subjectId, setSubjectId] = useState('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [exporting, setExporting] = useState(null)

  const teaching = useApi(() => facultyApi.teachingMap(), [])

  const classOptions = useMemo(() => {
    const map = new Map()
    ;(teaching.data ?? []).forEach((item) => map.set(item.class_id, item.class_name))
    return Array.from(map, ([value, label]) => ({ value: String(value), label }))
  }, [teaching.data])

  const subjectOptions = useMemo(() => {
    const map = new Map()
    ;(teaching.data ?? [])
      .filter((item) => !classId || String(item.class_id) === String(classId))
      .forEach((item) => map.set(item.subject_id, `${item.subject_name} (${item.subject_code})`))
    return Array.from(map, ([value, label]) => ({ value: String(value), label }))
  }, [teaching.data, classId])

  // Default to the first assigned class as soon as the map loads.
  const effectiveClassId = classId || classOptions[0]?.value || ''

  const report = useApi(
    () =>
      effectiveClassId
        ? reportApi.attendance({
            class_id: Number(effectiveClassId),
            subject_id: subjectId ? Number(subjectId) : undefined,
            from_date: fromDate || undefined,
            to_date: toDate || undefined,
          })
        : Promise.resolve({ data: null }),
    [effectiveClassId, subjectId, fromDate, toDate],
  )

  const chartData = useMemo(
    () =>
      (report.data?.rows ?? [])
        .filter((row) => row.total > 0)
        .map((row) => ({
          name: row.roll_number.slice(-3),
          percentage: row.percentage,
          status: row.status,
        })),
    [report.data],
  )

  const exportFile = async (kind) => {
    if (!effectiveClassId) return
    setExporting(kind)
    const params = new URLSearchParams({ class_id: effectiveClassId })
    if (subjectId) params.set('subject_id', subjectId)
    if (fromDate) params.set('from_date', fromDate)
    if (toDate) params.set('to_date', toDate)
    const path = kind === 'pdf' ? 'export-pdf' : 'export'
    try {
      const filename = await downloadFile(
        `/api/reports/attendance/${path}?${params.toString()}`,
        `attendance-report.${kind}`,
      )
      toast.success('Report downloaded', filename)
    } catch (err) {
      toast.error('Export failed', readError(err))
    } finally {
      setExporting(null)
    }
  }

  const belowThreshold = (report.data?.rows ?? []).filter(
    (row) => row.total > 0 && row.status !== 'safe',
  ).length

  return (
    <>
      <PageHeader title="Reports" subtitle="Attendance reports built from live database records">
        <button
          type="button" className="btn secondary"
          onClick={() => exportFile('csv')} disabled={!effectiveClassId || exporting}
        >
          {exporting === 'csv' ? <span className="spinner dark" /> : <Download size={15} />} CSV
        </button>
        <button
          type="button" className="btn secondary"
          onClick={() => exportFile('pdf')} disabled={!effectiveClassId || exporting}
        >
          {exporting === 'pdf' ? <span className="spinner dark" /> : <FileText size={15} />} PDF
        </button>
      </PageHeader>

      <div className="filters">
        <Select
          label="Class" value={effectiveClassId}
          onChange={(value) => { setClassId(value); setSubjectId('') }}
          options={classOptions} placeholder={null}
        />
        <Select label="Subject" value={subjectId} onChange={setSubjectId} options={subjectOptions} placeholder="All subjects" />
        <Field label="From date" htmlFor="report-from">
          <input id="report-from" type="date" className="input" value={fromDate}
            onChange={(event) => setFromDate(event.target.value)} />
        </Field>
        <Field label="To date" htmlFor="report-to">
          <input id="report-to" type="date" className="input" value={toDate}
            onChange={(event) => setToDate(event.target.value)} />
        </Field>
      </div>

      {report.data && (
        <div className="grid cols-4 mb">
          <StatCard icon={FileBarChart} label="Sessions" value={report.data.total_sessions} hint="In this period" />
          <StatCard
            icon={FileBarChart} label="Average attendance" value={`${report.data.average_percentage}%`}
            tone={report.data.average_percentage >= 75 ? 'green' : 'amber'}
          />
          <StatCard icon={FileBarChart} label="Students" value={report.data.rows.length} />
          <StatCard
            icon={FileBarChart} label="Below safe level" value={belowThreshold}
            tone={belowThreshold > 0 ? 'red' : 'green'} hint="Need attention"
          />
        </div>
      )}

      {chartData.length > 0 && (
        <Card
          title="Attendance distribution"
          subtitle={`${report.data?.class_name}${report.data?.subject_name ? ` · ${report.data.subject_name}` : ''}`}
          className="mb"
        >
          <div style={{ width: '100%', height: 260 }}>
            <ResponsiveContainer>
              <BarChart data={chartData} margin={{ top: 5, right: 10, bottom: 0, left: -20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} stroke="#94a3b8" interval={0} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} stroke="#94a3b8" />
                <Tooltip formatter={(value) => [`${value}%`, 'Attendance']} cursor={{ fill: '#f1f5f9' }} />
                <Bar dataKey="percentage" radius={[4, 4, 0, 0]}>
                  {chartData.map((entry) => (
                    <Cell key={entry.name} fill={percentageColor(entry.percentage)} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      )}

      <PlainCard
        title="Student-wise attendance"
        subtitle={report.data ? `${report.data.class_name} · ${report.data.subject_name ?? 'All subjects'}` : ''}
      >
        {!effectiveClassId ? (
          <EmptyState title="No classes assigned" message="You need an assigned class to generate reports." />
        ) : (
          <AsyncSection
            loading={report.loading}
            error={report.error}
            onRetry={report.refetch}
            isEmpty={(report.data?.rows.length ?? 0) === 0}
            emptyTitle="No data for this selection"
            emptyMessage="Try a different class, subject or date range."
          >
            <div className="table-wrap">
              <table className="data responsive">
                <thead>
                  <tr>
                    <th>Roll no.</th>
                    <th>Student</th>
                    <th className="num">Total</th>
                    <th className="num">Present</th>
                    <th className="num">Absent</th>
                    <th className="num">Late</th>
                    <th className="num">Excused</th>
                    <th>Percentage</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {(report.data?.rows ?? []).map((row) => (
                    <tr key={row.student_id}>
                      <td data-label="Roll no." className="bold">{row.roll_number}</td>
                      <td data-label="Student">{row.student_name}</td>
                      <td className="num" data-label="Total">{row.total}</td>
                      <td className="num" data-label="Present">{row.present}</td>
                      <td className="num" data-label="Absent">{row.absent}</td>
                      <td className="num" data-label="Late">{row.late}</td>
                      <td className="num" data-label="Excused">{row.excused}</td>
                      <td data-label="Percentage">
                        <div className="flex-center">
                          <ProgressBar value={row.percentage} status={row.status} />
                          <strong className="small nowrap">{row.percentage}%</strong>
                        </div>
                      </td>
                      <td data-label="Status"><StatusBadge status={row.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </AsyncSection>
        )}
      </PlainCard>
    </>
  )
}
