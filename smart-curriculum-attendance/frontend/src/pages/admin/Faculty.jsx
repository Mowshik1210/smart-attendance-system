import { useMemo, useState } from 'react'
import { Plus, UserCog } from 'lucide-react'
import { adminApi, referenceApi } from '../../services/endpoints'
import { useApi, useDebounced } from '../../hooks/useApi'
import { readError } from '../../services/api'
import { Field, PageHeader, PlainCard, SearchInput, Select } from '../../components/UI'
import { AsyncSection } from '../../components/States'
import Modal from '../../components/Modal'
import { useToast } from '../../context/ToastContext'

const EMPTY_FORM = {
  full_name: '', email: '', password: '', phone: '',
  employee_id: '', department_id: '', designation: '',
}

export default function AdminFaculty() {
  const toast = useToast()
  const [search, setSearch] = useState('')
  const [departmentId, setDepartmentId] = useState('')
  const debouncedSearch = useDebounced(search)

  const departments = useApi(() => referenceApi.departments(), [])
  const faculty = useApi(
    () =>
      adminApi.faculty({
        search: debouncedSearch || undefined,
        department_id: departmentId || undefined,
      }),
    [debouncedSearch, departmentId],
  )

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)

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

  const openEdit = (member) => {
    setEditing(member)
    setForm({
      full_name: member.full_name ?? '',
      email: member.email ?? '',
      password: '',
      phone: member.phone ?? '',
      employee_id: member.employee_id,
      department_id: member.department_id ? String(member.department_id) : '',
      designation: member.designation ?? '',
    })
    setErrors({})
    setModalOpen(true)
  }

  const validate = () => {
    const next = {}
    if (form.full_name.trim().length < 2) next.full_name = 'Enter the full name.'
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email)) next.email = 'Enter a valid email address.'
    if (!editing && form.password.length < 8) next.password = 'Password must be at least 8 characters.'
    if (!editing && !form.employee_id.trim()) next.employee_id = 'Enter the employee ID.'
    setErrors(next)
    return Object.keys(next).length === 0
  }

  const submit = async (event) => {
    event.preventDefault()
    if (!validate()) return
    setSaving(true)
    try {
      if (editing) {
        await adminApi.updateFaculty(editing.id, {
          full_name: form.full_name.trim(),
          email: form.email.trim(),
          phone: form.phone || null,
          department_id: form.department_id ? Number(form.department_id) : null,
          designation: form.designation || null,
        })
        toast.success('Faculty updated')
      } else {
        await adminApi.createFaculty({
          full_name: form.full_name.trim(),
          email: form.email.trim(),
          password: form.password,
          phone: form.phone || null,
          employee_id: form.employee_id.trim(),
          department_id: form.department_id ? Number(form.department_id) : null,
          designation: form.designation || null,
        })
        toast.success('Faculty created', 'Assign subjects from Faculty Assignments.')
      }
      setModalOpen(false)
      faculty.refetch()
    } catch (err) {
      toast.error('Could not save faculty', readError(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <PageHeader title="Faculty" subtitle="Manage teaching staff accounts">
        <button type="button" className="btn" onClick={openCreate}>
          <Plus size={15} /> Add faculty
        </button>
      </PageHeader>

      <div className="filters">
        <SearchInput value={search} onChange={setSearch} label="Search" placeholder="Name, employee ID or email" />
        <Select label="Department" value={departmentId} onChange={setDepartmentId}
          options={departmentOptions} placeholder="All departments" />
      </div>

      <PlainCard title={`${faculty.data?.length ?? 0} faculty member${(faculty.data?.length ?? 0) === 1 ? '' : 's'}`}>
        <AsyncSection
          loading={faculty.loading}
          error={faculty.error}
          onRetry={faculty.refetch}
          isEmpty={(faculty.data?.length ?? 0) === 0}
          emptyTitle="No faculty found"
          emptyMessage="Adjust your filters or add a new faculty member."
          emptyIcon={UserCog}
        >
          <div className="table-wrap">
            <table className="data responsive">
              <thead>
                <tr>
                  <th>Employee ID</th>
                  <th>Name</th>
                  <th>Designation</th>
                  <th>Department</th>
                  <th>Email</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {(faculty.data ?? []).map((member) => (
                  <tr key={member.id}>
                    <td data-label="Employee ID" className="bold">{member.employee_id}</td>
                    <td data-label="Name">{member.full_name}</td>
                    <td data-label="Designation">{member.designation ?? '—'}</td>
                    <td data-label="Department">{member.department_name ?? '—'}</td>
                    <td data-label="Email" className="small muted">{member.email}</td>
                    <td data-label="Status">
                      <span className={`badge ${member.is_active ? 'safe' : 'critical'}`}>
                        {member.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td data-label="">
                      <button type="button" className="btn secondary sm" onClick={() => openEdit(member)}>Edit</button>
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
        title={editing ? `Edit ${editing.full_name}` : 'Add faculty member'}
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <button type="button" className="btn secondary" onClick={() => setModalOpen(false)} disabled={saving}>Cancel</button>
            <button type="submit" form="faculty-form" className="btn" disabled={saving}>
              {saving && <span className="spinner" />} {editing ? 'Save changes' : 'Create faculty'}
            </button>
          </>
        }
      >
        <form id="faculty-form" onSubmit={submit} noValidate>
          <div className="grid cols-2" style={{ gap: 0, columnGap: 12 }}>
            <Field label="Full name" required error={errors.full_name} htmlFor="faculty-name">
              <input id="faculty-name" className={`input ${errors.full_name ? 'invalid' : ''}`} value={form.full_name}
                onChange={(event) => setForm({ ...form, full_name: event.target.value })} />
            </Field>
            <Field label="Email" required error={errors.email} htmlFor="faculty-email">
              <input id="faculty-email" type="email" className={`input ${errors.email ? 'invalid' : ''}`} value={form.email}
                onChange={(event) => setForm({ ...form, email: event.target.value })} />
            </Field>
            <Field label="Employee ID" required={!editing} error={errors.employee_id} htmlFor="faculty-employee">
              <input id="faculty-employee" className={`input ${errors.employee_id ? 'invalid' : ''}`}
                value={form.employee_id} disabled={Boolean(editing)}
                onChange={(event) => setForm({ ...form, employee_id: event.target.value })} />
            </Field>
            <Field label="Designation" htmlFor="faculty-designation">
              <input id="faculty-designation" className="input" value={form.designation}
                placeholder="Assistant Professor"
                onChange={(event) => setForm({ ...form, designation: event.target.value })} />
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
            <Field label="Phone" htmlFor="faculty-phone">
              <input id="faculty-phone" className="input" value={form.phone}
                onChange={(event) => setForm({ ...form, phone: event.target.value })} />
            </Field>
            {!editing && (
              <Field
                label="Temporary password" required error={errors.password}
                hint="Minimum 8 characters." htmlFor="faculty-password"
              >
                <input id="faculty-password" type="text" className={`input ${errors.password ? 'invalid' : ''}`}
                  value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} />
              </Field>
            )}
          </div>
        </form>
      </Modal>
    </>
  )
}
