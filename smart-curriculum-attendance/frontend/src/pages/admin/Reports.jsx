import { useMemo, useState } from 'react'
import { AlertTriangle, Download, FileBarChart } from 'lucide-react'
import { adminApi, reportApi } from '../../services/endpoints'
import { useApi, useDebounced } from '../../hooks/useApi'
import { downloadFile, readError } from '../../services/api'
import {
  PageHeader, PlainCard, ProgressBar, SearchInput, Select, StatCard, StatusBadge,
} from '../../components/UI'
import { AsyncSection } from '../../components/States'
import { useToast } from '../../context/ToastContext'

export default function AdminReports() {
  const toast = useToast()
  const [departmentId, setDepartmentId] = useState('')
  const [belowOnly, setBelowOnly] = useState(false)
  const [search, setSearch] = useState('')
  const [exporting, setExporting] = useState(false)
  const debouncedSearch = useDebounced(search)

  const departments = useApi(() => adminApi.departments(), [])
  const report = useApi(
    () =>
      reportApi.institution({
        department_id: departmentId || undefined,
        below_threshold_only: belowOnly,
      }),
    [departmentId, belowOnly],
  )

  const departmentOptions = useMemo(
    () => (departments.data ?? []).map((item) => ({ value: String(item.id), label: `${item.code} — ${item.name}` })),
    [departments.data],
  )

  const rows = useMemo(() => {
    const items = report.data?.rows ?? []
    const term = debouncedSearch.trim().toLowerCase()
    if (!term) return items
    return items.filter(
      (row) =>
        row.student_name.toLowerCase().includes(term) ||
        row.roll_number.toLowerCase().includes(term),
    )
  }, [report.data, debouncedSearch])

  const criticalCount = (report.data?.rows ?? []).filter((row) => row.status === 'critical').length
  const warningCount = (report.data?.rows ?? []).filter((row) => row.status === 'warning').length

  const exportCsv = async () => {
    setExporting(true)
    const params = new URLSearchParams()
    if (departmentId) params.set('department_id', departmentId)
    if (belowOnly) params.set('below_threshold_only', 'true')
    try {
      const filename = await downloadFile(
        `/api/reports/institution/export?${params.toString()}`,
        'institution-attendance.csv',
      )
      toast.success('Report downloaded', filename)
    } catch (err) {
      toast.error('Export failed', readError(err))
    } finally {
      setExporting(false)
    }
  }

  return (
    <>
      <PageHeader
        title="Attendance Reports"
        subtitle="Institution-wide attendance built from live records"
      >
        <button type="button" className="btn secondary" onClick={exportCsv} disabled={exporting}>
          {exporting ? <span className="spinner dark" /> : <Download size={15} />} Export CSV
        </button>
      </PageHeader>

      <div className="grid cols-4 mb">
        <StatCard icon={FileBarChart} label="Students listed" value={report.data?.count ?? 0} />
        <StatCard
          icon={FileBarChart} label="Average attendance" value={`${report.data?.average_percentage ?? 0}%`}
          tone={(report.data?.average_percentage ?? 0) >= 75 ? 'green' : 'amber'}
        />
        <StatCard icon={AlertTriangle} label="Warning" value={warningCount} tone="amber" />
        <StatCard icon={AlertTriangle} label="Critical" value={criticalCount} tone="red" />
      </div>

      <div className="filters">
        <SearchInput value={search} onChange={setSearch} label="Search" placeholder="Search by student name or roll number" />
        <Select label="Department" value={departmentId} onChange={setDepartmentId}
          options={departmentOptions} placeholder="All departments" />
        <div className="field">
          <label htmlFor="below-toggle">Filter</label>
          <button
            id="below-toggle" type="button"
            className={`btn ${belowOnly ? '' : 'secondary'}`}
            onClick={() => setBelowOnly((value) => !value)}
          >
            {belowOnly ? 'Showing below threshold' : 'Show below threshold only'}
          </button>
        </div>
      </div>

      <PlainCard title={`${rows.length} student${rows.length === 1 ? '' : 's'}`}>
        <AsyncSection
          loading={report.loading}
          error={report.error}
          onRetry={report.refetch}
          isEmpty={rows.length === 0}
          emptyTitle="No students match this view"
          emptyMessage="Adjust the department filter or clear the search."
        >
          <div className="table-wrap">
            <table className="data responsive">
              <thead>
                <tr>
                  <th>Roll no.</th>
                  <th>Student</th>
                  <th>Class</th>
                  <th>Dept.</th>
                  <th className="num">Total</th>
                  <th className="num">Present</th>
                  <th className="num">Absent</th>
                  <th>Percentage</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.student_id}>
                    <td data-label="Roll no." className="bold">{row.roll_number}</td>
                    <td data-label="Student">{row.student_name}</td>
                    <td data-label="Class">{row.class_name ?? '—'}</td>
                    <td data-label="Dept.">{row.department ?? '—'}</td>
                    <td className="num" data-label="Total">{row.total}</td>
                    <td className="num" data-label="Present">{row.present}</td>
                    <td className="num" data-label="Absent">{row.absent}</td>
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
      </PlainCard>
    </>
  )
}
