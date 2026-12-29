import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  CalendarPlus, CheckCircle2, ClipboardCheck, Save, UserCheck, UserX,
} from 'lucide-react'
import { attendanceApi, facultyApi } from '../../services/endpoints'
import { readError } from '../../services/api'
import { PageHeader, PlainCard, SearchInput, Select, Field } from '../../components/UI'
import { EmptyState, ErrorState, Loading } from '../../components/States'
import Modal from '../../components/Modal'
import { useToast } from '../../context/ToastContext'
import { ATTENDANCE_LABEL, formatDate, formatTime, todayISO } from '../../utils/format'

const STATUSES = ['present', 'absent', 'late', 'excused']

export default function MarkAttendance() {
  const toast = useToast()
  const [searchParams, setSearchParams] = useSearchParams()

  const [teachingMap, setTeachingMap] = useState([])
  const [mapLoading, setMapLoading] = useState(true)
  const [mapError, setMapError] = useState(null)

  const [classId, setClassId] = useState('')
  const [subjectId, setSubjectId] = useState('')
  const [sessionDate, setSessionDate] = useState(todayISO())
  const [startTime, setStartTime] = useState('09:00')
  const [endTime, setEndTime] = useState('09:50')
  const [topic, setTopic] = useState('')

  const [session, setSession] = useState(null)
  const [students, setStudents] = useState([])
  const [statuses, setStatuses] = useState({})
  const [rosterLoading, setRosterLoading] = useState(false)
  const [creating, setCreating] = useState(false)
  const [saving, setSaving] = useState(false)
  const [search, setSearch] = useState('')
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [formError, setFormError] = useState(null)

  useEffect(() => {
    const load = async () => {
      try {
        const { data } = await facultyApi.teachingMap()
        setTeachingMap(data)
      } catch (err) {
        setMapError(readError(err))
      } finally {
        setMapLoading(false)
      }
    }
    load()
  }, [])

  const classes = useMemo(() => {
    const map = new Map()
    teachingMap.forEach((item) => map.set(item.class_id, item.class_name))
    return Array.from(map, ([value, label]) => ({ value: String(value), label }))
  }, [teachingMap])

  const subjects = useMemo(() => {
    if (!classId) return []
    return teachingMap
      .filter((item) => String(item.class_id) === String(classId))
      .map((item) => ({
        value: String(item.subject_id),
        label: `${item.subject_name} (${item.subject_code})`,
      }))
  }, [teachingMap, classId])

  const loadSession = useCallback(
    async (id) => {
      setRosterLoading(true)
      try {
        const { data } = await attendanceApi.session(id)
        setSession(data.session)
        setStudents(data.students)
        setStatuses(
          Object.fromEntries(
            data.students.map((student) => [student.student_id, student.status ?? 'present']),
          ),
        )
        setClassId(String(data.session.class_id))
        setSubjectId(String(data.session.subject_id))
      } catch (err) {
        toast.error('Could not open session', readError(err))
        setSession(null)
      } finally {
        setRosterLoading(false)
      }
    },
    [toast],
  )

  // Deep link support: /faculty/attendance?session=76
  useEffect(() => {
    const id = searchParams.get('session')
    if (id) loadSession(Number(id))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const createSession = async (event) => {
    event.preventDefault()
    setFormError(null)
    if (!classId || !subjectId) {
      setFormError('Select both a class and a subject.')
      return
    }
    if (endTime <= startTime) {
      setFormError('The end time must be after the start time.')
      return
    }
    setCreating(true)
    try {
      const { data } = await attendanceApi.createSession({
        subject_id: Number(subjectId),
        class_id: Number(classId),
        session_date: sessionDate,
        start_time: `${startTime}:00`,
        end_time: `${endTime}:00`,
        topic: topic.trim() || null,
      })
      toast.success('Session created', `${data.subject_name} · ${formatDate(data.session_date)}`)
      setSearchParams({ session: String(data.id) })
      await loadSession(data.id)
    } catch (err) {
      setFormError(readError(err))
    } finally {
      setCreating(false)
    }
  }

  const setAll = (status) => {
    setStatuses(Object.fromEntries(students.map((student) => [student.student_id, status])))
  }

  const summary = useMemo(() => {
    const counts = { present: 0, absent: 0, late: 0, excused: 0 }
    Object.values(statuses).forEach((status) => {
      if (counts[status] !== undefined) counts[status] += 1
    })
    return counts
  }, [statuses])

  const visibleStudents = useMemo(() => {
    const term = search.trim().toLowerCase()
    if (!term) return students
    return students.filter(
      (student) =>
        student.full_name.toLowerCase().includes(term) ||
        student.roll_number.toLowerCase().includes(term),
    )
  }, [students, search])

  const save = async () => {
    setSaving(true)
    try {
      const { data } = await attendanceApi.saveRecords({
        session_id: session.id,
        records: students.map((student) => ({
          student_id: student.student_id,
          status: statuses[student.student_id] ?? 'present',
        })),
      })
      toast.success('Attendance saved', data.detail)
      setConfirmOpen(false)
      await loadSession(session.id)
    } catch (err) {
      toast.error('Unable to save attendance', readError(err))
    } finally {
      setSaving(false)
    }
  }

  const startNewSession = () => {
    setSession(null)
    setStudents([])
    setStatuses({})
    setSearchParams({})
  }

  if (mapLoading) return <Loading rows={6} />
  if (mapError) return <ErrorState message={mapError} onRetry={() => window.location.reload()} />
  if (teachingMap.length === 0) {
    return (
      <>
        <PageHeader title="Mark Attendance" />
        <div className="card">
          <EmptyState
            title="No classes assigned"
            message="You have not been assigned any subject or class yet. Please contact the administrator."
            icon={ClipboardCheck}
          />
        </div>
      </>
    )
  }

  return (
    <>
      <PageHeader
        title="Mark Attendance"
        subtitle="Create a class period, mark each student, then save"
      >
        {session && (
          <button type="button" className="btn secondary" onClick={startNewSession}>
            <CalendarPlus size={15} /> New session
          </button>
        )}
      </PageHeader>

      {!session && (
        <div className="card mb">
          <div className="card-header"><h3>1. Create attendance session</h3></div>
          <div className="card-body">
            {formError && <div className="alert error" role="alert">{formError}</div>}
            <form onSubmit={createSession}>
              <div className="filters" style={{ marginBottom: 0 }}>
                <Select
                  label="Class"
                  value={classId}
                  onChange={(value) => {
                    setClassId(value)
                    setSubjectId('')
                  }}
                  options={classes}
                  placeholder="Select class"
                />
                <Select
                  label="Subject"
                  value={subjectId}
                  onChange={setSubjectId}
                  options={subjects}
                  placeholder={classId ? 'Select subject' : 'Select a class first'}
                />
                <Field label="Date" required htmlFor="session-date">
                  <input
                    id="session-date"
                    type="date"
                    className="input"
                    value={sessionDate}
                    max={todayISO()}
                    onChange={(event) => setSessionDate(event.target.value)}
                  />
                </Field>
                <Field label="Start time" required htmlFor="start-time">
                  <input
                    id="start-time"
                    type="time"
                    className="input"
                    value={startTime}
                    onChange={(event) => setStartTime(event.target.value)}
                  />
                </Field>
                <Field label="End time" required htmlFor="end-time">
                  <input
                    id="end-time"
                    type="time"
                    className="input"
                    value={endTime}
                    onChange={(event) => setEndTime(event.target.value)}
                  />
                </Field>
              </div>
              <Field label="Topic covered (optional)" htmlFor="topic">
                <input
                  id="topic"
                  className="input"
                  value={topic}
                  placeholder="e.g. Karnaugh maps"
                  onChange={(event) => setTopic(event.target.value)}
                />
              </Field>
              <button type="submit" className="btn" disabled={creating}>
                {creating ? <span className="spinner" /> : <CalendarPlus size={15} />} Create session
              </button>
            </form>
          </div>
        </div>
      )}

      {rosterLoading && <Loading rows={8} />}

      {session && !rosterLoading && (
        <PlainCard
          title={`2. Mark students — ${session.subject_name}`}
          subtitle={`${session.class_name} · ${formatDate(session.session_date)} · ${formatTime(
            session.start_time,
          )} – ${formatTime(session.end_time)}${session.topic ? ` · ${session.topic}` : ''}`}
          actions={
            <div className="btn-group">
              <button type="button" className="btn secondary sm" onClick={() => setAll('present')}>
                <UserCheck size={14} /> All present
              </button>
              <button type="button" className="btn secondary sm" onClick={() => setAll('absent')}>
                <UserX size={14} /> All absent
              </button>
            </div>
          }
        >
          <div className="card-body tight" style={{ paddingTop: 13 }}>
            <SearchInput
              value={search}
              onChange={setSearch}
              label="Find student"
              placeholder="Search by name or roll number"
            />
          </div>

          {students.length === 0 ? (
            <EmptyState title="No students in this class" message="Add students to this class first." />
          ) : visibleStudents.length === 0 ? (
            <EmptyState title="No matching students" message="Try a different search term." />
          ) : (
            <div className="table-wrap">
              <table className="data responsive">
                <thead>
                  <tr>
                    <th style={{ width: 110 }}>Roll no.</th>
                    <th>Student</th>
                    <th style={{ width: 330 }}>Attendance status</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleStudents.map((student) => (
                    <tr key={student.student_id}>
                      <td data-label="Roll no." className="bold">{student.roll_number}</td>
                      <td data-label="Student">{student.full_name}</td>
                      <td data-label="Status">
                        <div className="status-buttons" role="group" aria-label={`Attendance for ${student.full_name}`}>
                          {STATUSES.map((status) => (
                            <button
                              key={status}
                              type="button"
                              className={`status-btn ${status} ${
                                statuses[student.student_id] === status ? 'active' : ''
                              }`}
                              aria-pressed={statuses[student.student_id] === status}
                              onClick={() =>
                                setStatuses((current) => ({ ...current, [student.student_id]: status }))
                              }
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

          {students.length > 0 && (
            <div className="summary-strip">
              <span className="summary-pill">Total: {students.length}</span>
              <span className="summary-pill" style={{ color: 'var(--safe)' }}>Present: {summary.present}</span>
              <span className="summary-pill" style={{ color: 'var(--crit)' }}>Absent: {summary.absent}</span>
              <span className="summary-pill" style={{ color: 'var(--warn)' }}>Late: {summary.late}</span>
              <span className="summary-pill" style={{ color: 'var(--info)' }}>Excused: {summary.excused}</span>
              <div style={{ flex: 1 }} />
              <button type="button" className="btn success" onClick={() => setConfirmOpen(true)} disabled={saving}>
                <Save size={15} /> Save attendance
              </button>
            </div>
          )}
        </PlainCard>
      )}

      <Modal
        open={confirmOpen}
        title="Confirm attendance"
        onClose={() => setConfirmOpen(false)}
        footer={
          <>
            <button type="button" className="btn secondary" onClick={() => setConfirmOpen(false)} disabled={saving}>
              Review again
            </button>
            <button type="button" className="btn success" onClick={save} disabled={saving}>
              {saving ? <span className="spinner" /> : <CheckCircle2 size={15} />} Confirm &amp; save
            </button>
          </>
        }
      >
        <p className="small muted mb">
          {session?.subject_name} · {session?.class_name} · {formatDate(session?.session_date)}
        </p>
        <div className="grid cols-2" style={{ gap: 9 }}>
          <SummaryTile label="Total students" value={students.length} />
          <SummaryTile label="Present" value={summary.present} tone="var(--safe)" />
          <SummaryTile label="Absent" value={summary.absent} tone="var(--crit)" />
          <SummaryTile label="Late" value={summary.late} tone="var(--warn)" />
          <SummaryTile label="Excused" value={summary.excused} tone="var(--info)" />
        </div>
        <p className="xsmall muted mt">
          Saving records this attendance in the database immediately. Students will see the updated
          percentage right away.
        </p>
      </Modal>
    </>
  )
}

function SummaryTile({ label, value, tone }) {
  return (
    <div style={{ background: 'var(--ink-50)', borderRadius: 8, padding: '10px 12px' }}>
      <div className="xsmall muted">{label}</div>
      <div style={{ fontSize: '1.3rem', fontWeight: 700, color: tone }}>{value}</div>
    </div>
  )
}
