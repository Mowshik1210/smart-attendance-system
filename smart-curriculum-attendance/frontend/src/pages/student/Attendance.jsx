import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronDown, ChevronUp, Download, ClipboardCheck } from 'lucide-react'
import { studentApi } from '../../services/endpoints'
import { useApi } from '../../hooks/useApi'
import { downloadFile, readError } from '../../services/api'
import {
  PageHeader, PlainCard, ProgressBar, ProgressRing, SearchInput, Select, StatCard, StatusBadge,
} from '../../components/UI'
import { AsyncSection } from '../../components/States'
import { useToast } from '../../context/ToastContext'
import { useAuth } from '../../context/AuthContext'
import { percentageColor, sortRows, titleCase } from '../../utils/format'

export default function StudentAttendance() {
  const { data, loading, error, refetch } = useApi(() => studentApi.attendance(), [])
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [sort, setSort] = useState({ key: 'subject_name', direction: 'asc' })
  const [exporting, setExporting] = useState(false)
  const navigate = useNavigate()
  const toast = useToast()
  const { student } = useAuth()

  const thresholds = data?.thresholds ?? { safe: 75, warning: 65 }

  const rows = useMemo(() => {
    const subjects = data?.subjects ?? []
    const term = search.trim().toLowerCase()
    const filtered = subjects.filter((subject) => {
      const matchesSearch =
        !term ||
        subject.subject_name.toLowerCase().includes(term) ||
        subject.subject_code.toLowerCase().includes(term)
      const matchesStatus = !statusFilter || subject.status === statusFilter
      return matchesSearch && matchesStatus
    })
    return sortRows(filtered, sort.key, sort.direction)
  }, [data, search, statusFilter, sort])

  const toggleSort = (key) => {
    setSort((current) =>
      current.key === key
        ? { key, direction: current.direction === 'asc' ? 'desc' : 'asc' }
        : { key, direction: 'asc' },
    )
  }

  const exportCsv = async () => {
    if (!student?.id) return
    setExporting(true)
    try {
      const filename = await downloadFile(
        `/api/reports/student/${student.id}/export`,
        'attendance-report.csv',
      )
      toast.success('Report downloaded', filename)
    } catch (err) {
      toast.error('Export failed', readError(err))
    } finally {
      setExporting(false)
    }
  }

  const SortIcon = ({ column }) =>
    sort.key === column ? (
      sort.direction === 'asc' ? <ChevronUp size={13} /> : <ChevronDown size={13} />
    ) : null

  return (
    <>
      <PageHeader
        title="My Attendance"
        subtitle="Subject-wise attendance calculated from recorded class sessions"
      >
        <button type="button" className="btn secondary" onClick={exportCsv} disabled={exporting || !student?.id}>
          {exporting ? <span className="spinner dark" /> : <Download size={15} />} Export CSV
        </button>
      </PageHeader>

      {data && (
        <div className="grid cols-4 mb">
          <StatCard
            icon={ClipboardCheck}
            label="Overall"
            value={`${data.percentage}%`}
            hint={titleCase(data.status)}
            tone={data.status === 'safe' ? 'green' : data.status === 'warning' ? 'amber' : 'red'}
          />
          <StatCard icon={ClipboardCheck} label="Total classes" value={data.total} hint="Excused periods excluded" />
          <StatCard icon={ClipboardCheck} label="Attended" value={data.present + data.late} hint={`${data.late} marked late`} tone="green" />
          <StatCard icon={ClipboardCheck} label="Absent" value={data.absent} hint={`${data.excused} excused`} tone="red" />
        </div>
      )}

      <div className="grid sidebar-split">
        <PlainCard title="Subject breakdown">
          <div className="card-body tight" style={{ paddingTop: 14 }}>
            <div className="filters">
              <SearchInput
                value={search}
                onChange={setSearch}
                label="Search subjects"
                placeholder="Search by subject name or code"
              />
              <Select
                label="Status"
                value={statusFilter}
                onChange={setStatusFilter}
                placeholder="All statuses"
                options={[
                  { value: 'safe', label: 'Safe' },
                  { value: 'warning', label: 'Warning' },
                  { value: 'critical', label: 'Critical' },
                ]}
              />
            </div>
          </div>

          <AsyncSection
            loading={loading}
            error={error}
            onRetry={refetch}
            isEmpty={rows.length === 0}
            emptyTitle={search || statusFilter ? 'No matching subjects' : 'No attendance recorded yet'}
            emptyMessage={
              search || statusFilter
                ? 'Try a different search term or clear the filters.'
                : 'Your subject-wise attendance appears once faculty records a session.'
            }
          >
            <div className="table-wrap">
              <table className="data responsive">
                <thead>
                  <tr>
                    <th className="sortable" onClick={() => toggleSort('subject_name')}>
                      Subject <SortIcon column="subject_name" />
                    </th>
                    <th className="num sortable" onClick={() => toggleSort('total')}>
                      Total <SortIcon column="total" />
                    </th>
                    <th className="num">Present</th>
                    <th className="num">Absent</th>
                    <th className="num">Late</th>
                    <th className="num">Excused</th>
                    <th className="sortable" onClick={() => toggleSort('percentage')}>
                      Percentage <SortIcon column="percentage" />
                    </th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((subject) => (
                    <tr
                      key={subject.subject_id}
                      className="clickable"
                      onClick={() => navigate(`/student/attendance/${subject.subject_id}`)}
                    >
                      <td data-label="Subject">
                        <div className="bold">{subject.subject_name}</div>
                        <div className="xsmall muted">{subject.subject_code}</div>
                      </td>
                      <td className="num" data-label="Total">{subject.total}</td>
                      <td className="num" data-label="Present">{subject.present}</td>
                      <td className="num" data-label="Absent">{subject.absent}</td>
                      <td className="num" data-label="Late">{subject.late}</td>
                      <td className="num" data-label="Excused">{subject.excused}</td>
                      <td data-label="Percentage">
                        <div className="flex-center">
                          <ProgressBar value={subject.percentage} status={subject.status} />
                          <strong className="small nowrap">{subject.percentage}%</strong>
                        </div>
                      </td>
                      <td data-label="Status"><StatusBadge status={subject.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="table-footer">
              Showing {rows.length} of {data?.subjects.length ?? 0} subjects · click a subject for its full history
            </div>
          </AsyncSection>
        </PlainCard>

        <div className="stack">
          {data && (
            <div className="card">
              <div className="card-header"><h3>Overall status</h3></div>
              <div className="card-body">
                <div className="flex-center" style={{ justifyContent: 'center', padding: '6px 0 14px' }}>
                  <ProgressRing
                    value={data.percentage}
                    color={percentageColor(data.percentage, thresholds)}
                    caption={`${data.total} classes`}
                  />
                </div>
                <div className="center"><StatusBadge status={data.status} /></div>
                <div className="mt-lg xsmall muted">
                  <div className="flex-between"><span>Safe</span><strong>≥ {thresholds.safe}%</strong></div>
                  <div className="flex-between"><span>Warning</span><strong>{thresholds.warning}% – {thresholds.safe}%</strong></div>
                  <div className="flex-between"><span>Critical</span><strong>&lt; {thresholds.warning}%</strong></div>
                  <p className="mt">
                    Late arrivals count as attended. Excused periods are excluded from the total.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  )
}
