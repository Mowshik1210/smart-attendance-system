import { useMemo, useState } from 'react'
import { Link2, Plus, Trash2 } from 'lucide-react'
import { adminApi } from '../../services/endpoints'
import { useApi } from '../../hooks/useApi'
import { readError } from '../../services/api'
import { Field, PageHeader, PlainCard, Select } from '../../components/UI'
import { AsyncSection } from '../../components/States'
import Modal, { ConfirmDialog } from '../../components/Modal'
import { useToast } from '../../context/ToastContext'

export default function AdminFacultyAssignments() {
  const toast = useToast()
  const [facultyFilter, setFacultyFilter] = useState('')
  const [classFilter, setClassFilter] = useState('')

  const faculty = useApi(() => adminApi.faculty(), [])
  const classes = useApi(() => adminApi.classes(), [])
  const subjects = useApi(() => adminApi.subjects(), [])
  const assignments = useApi(
    () =>
      adminApi.facultyAssignments({
        faculty_id: facultyFilter || undefined,
        class_id: classFilter || undefined,
      }),
    [facultyFilter, classFilter],
  )

  const [modalOpen, setModalOpen] = useState(false)
  const [form, setForm] = useState({ faculty_id: '', subject_id: '', class_id: '' })
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const facultyOptions = useMemo(
    () => (faculty.data ?? []).map((item) => ({ value: String(item.id), label: `${item.full_name} (${item.employee_id})` })),
    [faculty.data],
  )
  const classOptions = useMemo(
    () => (classes.data ?? []).map((item) => ({ value: String(item.id), label: item.class_name })),
    [classes.data],
  )
  const subjectOptions = useMemo(
    () => (subjects.data ?? []).map((item) => ({ value: String(item.id), label: `${item.subject_code} — ${item.subject_name}` })),
    [subjects.data],
  )

  const validate = () => {
    const next = {}
    if (!form.faculty_id) next.faculty_id = 'Select a faculty member.'
    if (!form.subject_id) next.subject_id = 'Select a subject.'
    if (!form.class_id) next.class_id = 'Select a class.'
    setErrors(next)
    return Object.keys(next).length === 0
  }

  const submit = async (event) => {
    event.preventDefault()
    if (!validate()) return
    setSaving(true)
    try {
      await adminApi.createFacultyAssignment({
        faculty_id: Number(form.faculty_id),
        subject_id: Number(form.subject_id),
        class_id: Number(form.class_id),
      })
      toast.success('Assignment created', 'The faculty member can now mark attendance for this class.')
      setModalOpen(false)
      assignments.refetch()
    } catch (err) {
      toast.error('Could not create assignment', readError(err))
    } finally {
      setSaving(false)
    }
  }

  const confirmDelete = async () => {
    setDeleting(true)
    try {
      await adminApi.removeFacultyAssignment(deleteTarget.id)
      toast.success('Assignment removed')
      setDeleteTarget(null)
      assignments.refetch()
    } catch (err) {
      toast.error('Could not remove', readError(err))
    } finally {
      setDeleting(false)
    }
  }

  return (
    <>
      <PageHeader
        title="Faculty Assignments"
        subtitle="Decide which faculty member teaches which subject to which class"
      >
        <button
          type="button" className="btn"
          onClick={() => { setForm({ faculty_id: '', subject_id: '', class_id: '' }); setErrors({}); setModalOpen(true) }}
        >
          <Plus size={15} /> New assignment
        </button>
      </PageHeader>

      <div className="filters">
        <Select label="Faculty" value={facultyFilter} onChange={setFacultyFilter}
          options={facultyOptions} placeholder="All faculty" />
        <Select label="Class" value={classFilter} onChange={setClassFilter}
          options={classOptions} placeholder="All classes" />
      </div>

      <PlainCard title={`${assignments.data?.length ?? 0} teaching assignment${(assignments.data?.length ?? 0) === 1 ? '' : 's'}`}>
        <AsyncSection
          loading={assignments.loading}
          error={assignments.error}
          onRetry={assignments.refetch}
          isEmpty={(assignments.data?.length ?? 0) === 0}
          emptyTitle="No assignments yet"
          emptyMessage="Assign a subject and class to a faculty member so they can record attendance."
          emptyIcon={Link2}
        >
          <div className="table-wrap">
            <table className="data responsive">
              <thead>
                <tr>
                  <th>Faculty</th>
                  <th>Subject</th>
                  <th>Class</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {(assignments.data ?? []).map((item) => (
                  <tr key={item.id}>
                    <td data-label="Faculty" className="bold">{item.faculty_name}</td>
                    <td data-label="Subject">
                      <div>{item.subject_name}</div>
                      <div className="xsmall muted">{item.subject_code}</div>
                    </td>
                    <td data-label="Class">{item.class_name}</td>
                    <td data-label="">
                      <button
                        type="button" className="btn ghost sm" onClick={() => setDeleteTarget(item)}
                        aria-label="Remove assignment"
                      >
                        <Trash2 size={14} />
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
        open={modalOpen}
        title="Assign faculty to a subject"
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <button type="button" className="btn secondary" onClick={() => setModalOpen(false)} disabled={saving}>Cancel</button>
            <button type="submit" form="assignment-map-form" className="btn" disabled={saving}>
              {saving && <span className="spinner" />} Create assignment
            </button>
          </>
        }
      >
        <form id="assignment-map-form" onSubmit={submit} noValidate>
          <Field label="Faculty member" required error={errors.faculty_id}>
            <select className={`select ${errors.faculty_id ? 'invalid' : ''}`} value={form.faculty_id}
              onChange={(event) => setForm({ ...form, faculty_id: event.target.value })}>
              <option value="">Select faculty</option>
              {facultyOptions.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </Field>
          <Field label="Subject" required error={errors.subject_id}>
            <select className={`select ${errors.subject_id ? 'invalid' : ''}`} value={form.subject_id}
              onChange={(event) => setForm({ ...form, subject_id: event.target.value })}>
              <option value="">Select subject</option>
              {subjectOptions.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </Field>
          <Field label="Class" required error={errors.class_id}>
            <select className={`select ${errors.class_id ? 'invalid' : ''}`} value={form.class_id}
              onChange={(event) => setForm({ ...form, class_id: event.target.value })}>
              <option value="">Select class</option>
              {classOptions.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </Field>
          <p className="xsmall muted">
            Faculty can only mark attendance and publish content for the combinations listed here.
          </p>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Remove teaching assignment"
        message={`Remove ${deleteTarget?.faculty_name} from ${deleteTarget?.subject_name} for ${deleteTarget?.class_name}? Existing attendance records are kept.`}
        confirmLabel="Remove"
        danger
        busy={deleting}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />
    </>
  )
}
