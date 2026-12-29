import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { History, Pencil } from 'lucide-react'
import { attendanceApi, facultyApi } from '../../services/endpoints'
import { useApi } from '../../hooks/useApi'
import { readError } from '../../services/api'
import { PageHeader, PlainCard, Select, Field } from '../../components/UI'
import { AsyncSection, Loading } from '../../components/States'
import Modal from '../../components/Modal'
import { useToast } from '../../context/ToastContext'
import { ATTENDANCE_LABEL, formatDate, formatTime } from '../../utils/format'

const STATUSES = ['present', 'absent', 'late', 'excused']

export default function AttendanceHistory() {
  const toast = useToast()
  const [classId, setClassId] = useState('')
  const [subjectId, setSubjectId] = useState('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')

  const teaching = useApi(() => facultyApi.teachingMap(), [])
  const sessions = useApi(
    () =>
      attendanceApi.listSessions({
        class_id: classId || undefined,
        subject_id: subjectId || undefined,
        from_date: fromDate || undefined,
        to_date: toDate || undefined,
        limit: 100,
      }),
    [classId, subjectId, fromDate, toDate],
  )

  const [openSession, setOpenSession] = useState(null)
  const [roster, setRoster] = useState([])
  const [rosterLoading, setRosterLoading] = useState(false)
  const [savingId, setSavingId] = useState(null)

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

  useEffect(() => {
    if (!openSession) return
    let active = true
    const load = async () => {
      setRosterLoading(true)
      try {
        const { data } = await attendanceApi.session(openSession.id)
        if (active) setRoster(data.students)
      } catch (err) {
        toast.error('Could not load session', readError(err))
      } finally {
        if (active) setRosterLoading(false)
      }
    }
    load()
    return () => {
      active = false
    }
  }, [openSession, toast])

  // Editing needs the record id, so reload the roster and patch by student.
  const changeStatus = async (student, status) => {
    setSavingId(student.student_id)
    try {
      const { data } = await attendanceApi.session(openSession.id)
      const current = data.students.find((row) => row.student_id === student.student_id)
      if (!current || current.status === null) {
        toast.error('No record to edit', 'This student has no saved attendance for this session.')
        return
      }
      await attendanceApi.saveRecords({
        session_id: openSession.id,
        records: [{ student_id: student.student_id, status }],
      })
      setRoster((rows) =>
        rows.map((row) => (row.student_id === student.student_id ? { ...row, status } : row)),
      )
      toast.success('Attendance updated', `${student.full_name} marked ${ATTENDANCE_LABEL[status]}`)
      sessions.refetch()
    } catch (err) {
      toast.error('Unable to update', readError(err))
    } finally {
      setSavingId(null)
    }
  }

  return (
    <>
      <PageHeader
        title="Attendance History"
        subtitle="Every session you have recorded, with the option to correct entries"
      >
        <Link className="btn" to="/faculty/attendance">Mark attendance</Link>
      </PageHeader>

      <div className="filters">
        <Select label="Class" value={classId} onChange={(value) => { setClassId(value); setSubjectId('') }}
          options={classOptions} placeholder="All classes" />
        <Select label="Subject" value={subjectId} onChange={setSubjectId} options={subjectOptions} placeholder="All subjects" />
        <Field label="From date" htmlFor="from-date">
          <input id="from-date" type="date" className="input" value={fromDate}
            onChange={(event) => setFromDate(event.target.value)} />
        </Field>
        <Field label="To date" htmlFor="to-date">
          <input id="to-date" type="date" className="input" value={toDate}
            onChange={(event) => setToDate(event.target.value)} />
        </Field>
        {(classId || subjectId || fromDate || toDate) && (
          <div className="field">
            <label htmlFor="clear-filters" className="sr-only">Clear filters</label>
            <button id="clear-filters" type="button" className="btn secondary"
              onClick={() => { setClassId(''); setSubjectId(''); setFromDate(''); setToDate('') }}>
              Clear filters
            </button>
          </div>
        )}
      </div>

      <PlainCard title={`${sessions.data?.length ?? 0} session${(sessions.data?.length ?? 0) === 1 ? '' : 's'}`}>
        <AsyncSection
          loading={sessions.loading}
          error={sessions.error}
          onRetry={sessions.refetch}
          isEmpty={(sessions.data?.length ?? 0) === 0}
          emptyTitle="No sessions found"
          emptyMessage="No attendance sessions match the selected filters."
          emptyIcon={History}
        >
          <div className="table-wrap">
            <table className="data responsive">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Subject</th>
                  <th>Class</th>
                  <th>Time</th>
                  <th className="num">Present</th>
                  <th className="num">Absent</th>
                  <th className="num">Late</th>
                  <th className="num">Excused</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {(sessions.data ?? []).map((session) => (
                  <tr key={session.id}>
                    <td data-label="Date" className="nowrap">{formatDate(session.session_date)}</td>
                    <td data-label="Subject">
                      <div className="bold">{session.subject_name}</div>
                      {session.topic && <div className="xsmall muted">{session.topic}</div>}
                    </td>
                    <td data-label="Class">{session.class_name}</td>
                    <td data-label="Time" className="nowrap xsmall">
                      {formatTime(session.start_time)} – {formatTime(session.end_time)}
                    </td>
                    <td className="num" data-label="Present">{session.present_count}</td>
                    <td className="num" data-label="Absent">{session.absent_count}</td>
                    <td className="num" data-label="Late">{session.late_count}</td>
                    <td className="num" data-label="Excused">{session.excused_count}</td>
                    <td data-label="">
                      <button type="button" className="btn secondary sm" onClick={() => setOpenSession(session)}>
                        <Pencil size={13} /> Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </AsyncSection>
      </PlainCard>

      <Modal
        open={Boolean(openSession)}
        wide
        title={openSession ? `${openSession.subject_name} — ${formatDate(openSession.session_date)}` : ''}
        onClose={() => setOpenSession(null)}
        footer={
          <button type="button" className="btn secondary" onClick={() => setOpenSession(null)}>Close</button>
        }
      >
        <p className="small muted mb">
          Every change is recorded in the audit log and the student is notified automatically.
        </p>
        {rosterLoading ? (
          <Loading rows={6} />
        ) : (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Roll no.</th>
                  <th>Student</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {roster.map((student) => (
                  <tr key={student.student_id}>
                    <td className="bold">{student.roll_number}</td>
                    <td>{student.full_name}</td>
                    <td>
                      <div className="status-buttons">
                        {STATUSES.map((status) => (
                          <button
                            key={status}
                            type="button"
                            disabled={savingId === student.student_id}
                            className={`status-btn ${status} ${student.status === status ? 'active' : ''}`}
                            onClick={() => changeStatus(student, status)}
                          >
                            {ATTENDANCE_LABEL[status]}
                          </button>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Modal>
    </>
  )
}
