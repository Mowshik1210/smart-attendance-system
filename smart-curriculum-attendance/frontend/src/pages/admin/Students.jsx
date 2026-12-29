import { useMemo, useState } from 'react'
import { GraduationCap, Plus, Power } from 'lucide-react'
import { adminApi, referenceApi } from '../../services/endpoints'
import { useApi, useDebounced } from '../../hooks/useApi'
import { readError } from '../../services/api'
import { Field, PageHeader, PlainCard, SearchInput, Select } from '../../components/UI'
import { AsyncSection } from '../../components/States'
import Modal, { ConfirmDialog } from '../../components/Modal'
import { useToast } from '../../context/ToastContext'

const EMPTY_FORM = {
  full_name: '', email: '', password: '', phone: '', roll_number: '',
  register_number: '', class_id: '', department_id: '', admission_year: '',
}

export default function AdminStudents() {
  const toast = useToast()
  const [search, setSearch] = useState('')
  const [classId, setClassId] = useState('')
  const [departmentId, setDepartmentId] = useState('')
  const debouncedSearch = useDebounced(search)

  const classes = useApi(() => referenceApi.classes(), [])
  const departments = useApi(() => referenceApi.departments(), [])
  const students = useApi(
    () =>
      adminApi.students({
        search: debouncedSearch || undefined,
        class_id: classId || undefined,
        department_id: departmentId || undefined,
      }),
    [debouncedSearch, classId, departmentId],
  )

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const [toggleTarget, setToggleTarget] = useState(null)
  const [toggling, setToggling] = useState(false)

  const classOptions = useMemo(
    () => (classes.data ?? []).map((item) => ({ value: String(item.id), label: item.class_name })),
    [classes.data],
  )
  const departmentOptions = useMemo(
    () => (departments.data ?? []).map((item) => ({ value: String(item.id), label: `${item.code} — ${item.name}` })),
    [departments.data],
  )

  const openCreate = () => {
    setEditing(null)
    setForm(EMPTY_FORM)
    setErrors({})
    setModalOpen(true)
  }

  const openEdit = (student) => {
    setEditing(student)
    setForm({
      full_name: student.full_name ?? '',
      email: student.email ?? '',
      password: '',
      phone: student.phone ?? '',
      roll_number: student.roll_number,
      register_number: student.register_number,
      class_id: student.class_id ? String(student.class_id) : '',
      department_id: student.department_id ? String(student.department_id) : '',
      admission_year: student.admission_year ? String(student.admission_year) : '',
    })
    setErrors({})
    setModalOpen(true)
  }

  const validate = () => {
    const next = {}
    if (form.full_name.trim().length < 2) next.full_name = 'Enter the full name.'
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email)) next.email = 'Enter a valid email address.'
    if (!editing && form.password.length < 8) next.password = 'Password must be at least 8 characters.'
    if (!form.roll_number.trim()) next.roll_number = 'Enter the roll number.'
    if (!form.register_number.trim()) next.register_number = 'Enter the register number.'
    setErrors(next)
    return Object.keys(next).length === 0
  }

  const submit = async (event) => {
    event.preventDefault()
    if (!validate()) return
    setSaving(true)
    try {
      if (editing) {
        await adminApi.updateStudent(editing.id, {
          full_name: form.full_name.trim(),
          email: form.email.trim(),
          phone: form.phone || null,
          roll_number: form.roll_number.trim(),
          register_number: form.register_number.trim(),
          class_id: form.class_id ? Number(form.class_id) : null,
          department_id: form.department_id ? Number(form.department_id) : null,
        })
        toast.success('Student updated')
      } else {
        await adminApi.createStudent({
          full_name: form.full_name.trim(),
          email: form.email.trim(),
          password: form.password,
          phone: form.phone || null,
          roll_number: form.roll_number.trim(),
          register_number: form.register_number.trim(),
          class_id: form.class_id ? Number(form.class_id) : null,
          department_id: form.department_id ? Number(form.department_id) : null,
          admission_year: form.admission_year ? Number(form.admission_year) : null,
        })
        toast.success('Student created', 'The account can now sign in.')
      }
      setModalOpen(false)
      students.refetch()
    } catch (err) {
      toast.error('Could not save student', readError(err))
    } finally {
      setSaving(false)
    }
  }

  const confirmToggle = async () => {
    setToggling(true)
    try {
      const { data } = await adminApi.toggleStudent(toggleTarget.id)
      toast.success(data.message)
      setToggleTarget(null)
      students.refetch()
    } catch (err) {
      toast.error('Could not update', readError(err))
    } finally {
      setToggling(false)
    }
  }

  return (
    <>
      <PageHeader title="Students" subtitle="Create, search and manage student accounts">
        <button type="button" className="btn" onClick={openCreate}>
          <Plus size={15} /> Add student
        </button>
      </PageHeader>

      <div className="filters">
        <SearchInput value={search} onChange={setSearch} label="Search" placeholder="Name, roll number, register number or email" />
        <Select label="Class" value={classId} onChange={setClassId} options={classOptions} placeholder="All classes" />
        <Select label="Department" value={departmentId} onChange={setDepartmentId} options={departmentOptions} placeholder="All departments" />
      </div>

      <PlainCard title={`${students.data?.length ?? 0} student${(students.data?.length ?? 0) === 1 ? '' : 's'}`}>
        <AsyncSection
          loading={students.loading}
          error={students.error}
          onRetry={students.refetch}
          isEmpty={(students.data?.length ?? 0) === 0}
          emptyTitle="No students found"
          emptyMessage="Adjust your filters or add a new student."
          emptyIcon={GraduationCap}
        >
          <div className="table-wrap">
            <table className="data responsive">
              <thead>
                <tr>
                  <th>Roll no.</th>
                  <th>Name</th>
                  <th>Class</th>
                  <th>Email</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {(students.data ?? []).map((student) => (
                  <tr key={student.id}>
                    <td data-label="Roll no." className="bold">{student.roll_number}</td>
                    <td data-label="Name">
                      <div>{student.full_name}</div>
                      <div className="xsmall muted">{student.register_number}</div>
                    </td>
                    <td data-label="Class">{student.class_name ?? '—'}</td>
                    <td data-label="Email" className="small muted">{student.email}</td>
                    <td data-label="Status">
                      <span className={`badge ${student.is_active ? 'safe' : 'critical'}`}>
                        {student.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td data-label="">
                      <div className="btn-group">
                        <button type="button" className="btn secondary sm" onClick={() => openEdit(student)}>Edit</button>
                        <button
                          type="button" className="btn ghost sm" onClick={() => setToggleTarget(student)}
                          aria-label={student.is_active ? 'Deactivate student' : 'Activate student'}
                        >
                          <Power size={14} />
                        </button>
                      </div>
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
        wide
        title={editing ? `Edit ${editing.full_name}` : 'Add student'}
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <button type="button" className="btn secondary" onClick={() => setModalOpen(false)} disabled={saving}>Cancel</button>
            <button type="submit" form="student-form" className="btn" disabled={saving}>
              {saving && <span className="spinner" />} {editing ? 'Save changes' : 'Create student'}
            </button>
          </>
        }
      >
        <form id="student-form" onSubmit={submit} noValidate>
          <div className="grid cols-2" style={{ gap: 0, columnGap: 12 }}>
            <Field label="Full name" required error={errors.full_name} htmlFor="student-name">
              <input id="student-name" className={`input ${errors.full_name ? 'invalid' : ''}`} value={form.full_name}
                onChange={(event) => setForm({ ...form, full_name: event.target.value })} />
            </Field>
            <Field label="Email" required error={errors.email} htmlFor="student-email">
              <input id="student-email" type="email" className={`input ${errors.email ? 'invalid' : ''}`} value={form.email}
                onChange={(event) => setForm({ ...form, email: event.target.value })} />
            </Field>
            <Field label="Roll number" required error={errors.roll_number} htmlFor="student-roll">
              <input id="student-roll" className={`input ${errors.roll_number ? 'invalid' : ''}`} value={form.roll_number}
                onChange={(event) => setForm({ ...form, roll_number: event.target.value })} />
            </Field>
            <Field label="Register number" required error={errors.register_number} htmlFor="student-register">
              <input id="student-register" className={`input ${errors.register_number ? 'invalid' : ''}`} value={form.register_number}
                onChange={(event) => setForm({ ...form, register_number: event.target.value })} />
            </Field>
            <Field label="Class">
              <select className="select" value={form.class_id}
                onChange={(event) => setForm({ ...form, class_id: event.target.value })}>
                <option value="">Not assigned</option>
                {classOptions.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </Field>
            <Field label="Department">
              <select className="select" value={form.department_id}
                onChange={(event) => setForm({ ...form, department_id: event.target.value })}>
                <option value="">Not assigned</option>
                {departmentOptions.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </Field>
            <Field label="Phone" htmlFor="student-phone">
              <input id="student-phone" className="input" value={form.phone}
                onChange={(event) => setForm({ ...form, phone: event.target.value })} />
            </Field>
            {!editing && (
              <>
                <Field label="Admission year" htmlFor="student-admission">
                  <input id="student-admission" type="number" className="input" value={form.admission_year}
                    placeholder="2025" onChange={(event) => setForm({ ...form, admission_year: event.target.value })} />
                </Field>
                <Field
                  label="Temporary password" required error={errors.password}
                  hint="Minimum 8 characters. Ask the student to change it after first sign-in."
                  htmlFor="student-password"
                >
                  <input id="student-password" type="text" className={`input ${errors.password ? 'invalid' : ''}`}
                    value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} />
                </Field>
              </>
            )}
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(toggleTarget)}
        title={toggleTarget?.is_active ? 'Deactivate student' : 'Activate student'}
        message={
          toggleTarget?.is_active
            ? `${toggleTarget?.full_name} will no longer be able to sign in. Their records are kept.`
            : `${toggleTarget?.full_name} will be able to sign in again.`
        }
        confirmLabel={toggleTarget?.is_active ? 'Deactivate' : 'Activate'}
        danger={toggleTarget?.is_active}
        busy={toggling}
        onClose={() => setToggleTarget(null)}
        onConfirm={confirmToggle}
      />
    </>
  )
}
