import { useEffect, useState } from 'react'
import { Users, Search } from 'lucide-react'
import { facultyApi } from '../../services/endpoints'
import { useApi, useDebounced } from '../../hooks/useApi'
import { readError } from '../../services/api'
import { PageHeader, PlainCard, SearchInput, StatCard } from '../../components/UI'
import { AsyncSection, EmptyState, Loading } from '../../components/States'

export default function FacultyClasses() {
  const classes = useApi(() => facultyApi.classes(), [])
  const subjects = useApi(() => facultyApi.subjects(), [])
  const [selected, setSelected] = useState(null)
  const [students, setStudents] = useState([])
  const [studentsLoading, setStudentsLoading] = useState(false)
  const [studentsError, setStudentsError] = useState(null)
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebounced(search)

  useEffect(() => {
    if (!selected) return
    let active = true
    const load = async () => {
      setStudentsLoading(true)
      setStudentsError(null)
      try {
        const { data } = await facultyApi.classStudents(selected.id, {
          search: debouncedSearch || undefined,
        })
        if (active) setStudents(data)
      } catch (err) {
        if (active) setStudentsError(readError(err))
      } finally {
        if (active) setStudentsLoading(false)
      }
    }
    load()
    return () => {
      active = false
    }
  }, [selected, debouncedSearch])

  const totalStudents = (classes.data ?? []).reduce(
    (sum, item) => sum + (item.student_count ?? 0),
    0,
  )

  return (
    <>
      <PageHeader title="My Classes" subtitle="Classes and subjects assigned to you this academic year" />

      <div className="grid cols-3 mb">
        <StatCard icon={Users} label="Classes" value={classes.data?.length ?? 0} />
        <StatCard icon={Users} label="Students" value={totalStudents} tone="sky" />
        <StatCard icon={Users} label="Subjects" value={subjects.data?.length ?? 0} tone="green" />
      </div>

      <div className="grid sidebar-split">
        <PlainCard title="Assigned classes" subtitle="Select a class to view its roster">
          <AsyncSection
            loading={classes.loading}
            error={classes.error}
            onRetry={classes.refetch}
            isEmpty={(classes.data?.length ?? 0) === 0}
            emptyTitle="No classes assigned"
            emptyMessage="Contact the administrator to be assigned to a class."
          >
            <div className="table-wrap">
              <table className="data responsive">
                <thead>
                  <tr>
                    <th>Class</th>
                    <th>Department</th>
                    <th className="num">Semester</th>
                    <th className="num">Students</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {(classes.data ?? []).map((item) => (
                    <tr key={item.id}>
                      <td data-label="Class" className="bold">{item.class_name}</td>
                      <td data-label="Department">{item.department_name}</td>
                      <td className="num" data-label="Semester">{item.semester}</td>
                      <td className="num" data-label="Students">{item.student_count}</td>
                      <td data-label="">
                        <button
                          type="button"
                          className={`btn ${selected?.id === item.id ? '' : 'secondary'} sm`}
                          onClick={() => setSelected(item)}
                        >
                          View roster
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </AsyncSection>
        </PlainCard>

        <PlainCard title="My subjects">
          <AsyncSection
            loading={subjects.loading}
            error={subjects.error}
            onRetry={subjects.refetch}
            isEmpty={(subjects.data?.length ?? 0) === 0}
            emptyTitle="No subjects assigned"
            emptyMessage="Subjects assigned to you will be listed here."
          >
            <div className="card-body">
              {(subjects.data ?? []).map((subject) => (
                <div className="list-row" key={subject.id}>
                  <div className="grow">
                    <div className="list-title">{subject.subject_name}</div>
                    <div className="list-meta">
                      {subject.subject_code} · Semester {subject.semester} · {subject.credits} credits
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </AsyncSection>
        </PlainCard>
      </div>

      {selected && (
        <div className="mt-lg">
          <PlainCard
            title={`Roster — ${selected.class_name}`}
            subtitle={`${students.length} student${students.length === 1 ? '' : 's'} listed`}
            actions={
              <button type="button" className="btn ghost sm" onClick={() => setSelected(null)}>
                Close
              </button>
            }
          >
            <div className="card-body tight" style={{ paddingTop: 13 }}>
              <SearchInput
                value={search}
                onChange={setSearch}
                label="Search students"
                placeholder="Search by name or roll number"
              />
            </div>
            {studentsLoading ? (
              <Loading rows={5} />
            ) : studentsError ? (
              <div className="card-body small" style={{ color: 'var(--crit)' }}>{studentsError}</div>
            ) : students.length === 0 ? (
              <EmptyState title="No students found" message="Try a different search term." icon={Search} />
            ) : (
              <div className="table-wrap">
                <table className="data responsive">
                  <thead>
                    <tr>
                      <th>Roll no.</th>
                      <th>Name</th>
                      <th>Register number</th>
                      <th>Email</th>
                    </tr>
                  </thead>
                  <tbody>
                    {students.map((student) => (
                      <tr key={student.id}>
                        <td data-label="Roll no." className="bold">{student.roll_number}</td>
                        <td data-label="Name">{student.full_name}</td>
                        <td data-label="Register number">{student.register_number}</td>
                        <td data-label="Email" className="small muted">{student.email}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </PlainCard>
        </div>
      )}
    </>
  )
}
