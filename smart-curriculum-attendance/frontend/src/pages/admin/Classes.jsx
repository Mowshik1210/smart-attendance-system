import { useMemo, useState } from 'react'
import { Plus, Trash2, Users } from 'lucide-react'
import { adminApi } from '../../services/endpoints'
import { useApi, useDebounced } from '../../hooks/useApi'
import { readError } from '../../services/api'
import { Field, PageHeader, PlainCard, SearchInput, Select } from '../../components/UI'
import { AsyncSection } from '../../components/States'
import Modal, { ConfirmDialog } from '../../components/Modal'
import { useToast } from '../../context/ToastContext'

const YEARS = ['I', 'II', 'III', 'IV']

export default function AdminClasses() {
  const toast = useToast()
  const [search, setSearch] = useState('')
  const [departmentFilter, setDepartmentFilter] = useState('')
  const debouncedSearch = useDebounced(search)

  const departments = useApi(() => adminApi.departments(), [])
  const years = useApi(() => adminApi.academicYears(), [])
  const classes = useApi(
    () =>
      adminApi.classes({
        search: debouncedSearch || undefined,
        department_id: departmentFilter || undefined,
      }),
    [debouncedSearch, departmentFilter],
  )

  const [modalOpen, setModalOpen] = useState(false)
  const [form, setForm] = useState({ department_id: '', academic_year_id: '', year: 'II', section: 'A', semester: '3' })
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const departmentOptions = useMemo(
    () => (departments.data ?? []).map((item) => ({ value: String(item.id), label: `${item.code} — ${item.name}` })),
    [departments.data],
  )
  const yearOptions = useMemo(
    () => (years.data ?? []).map((item) => ({ value: String(item.id), label: item.name })),
    [years.data],
  )

  const openCreate = () => {
    const currentYear = (years.data ?? []).find((item) => item.is_current)
    setForm({
      department_id: departmentOptions[0]?.value ?? '',
      academic_year_id: currentYear ? String(currentYear.id) : (yearOptions[0]?.value ?? ''),
      year: 'II',
      section: 'A',
      semester: '3',
    })
    setErrors({})
    setModalOpen(true)
  }

  const validate = () => {
    const next = {}
    if (!form.department_id) next.department_id = 'Select a department.'
    if (!form.academic_year_id) next.academic_year_id = 'Select an academic year.'
    if (!form.section.trim()) next.section = 'Enter a section, e.g. A.'
    const semester = Number(form.semester)
    if (!semester || semester < 1 || semester > 10) next.semester = 'Semester must be between 1 and 10.'
    setErrors(next)
    return Object.keys(next).length === 0
  }

  const submit = async (event) => {
    event.preventDefault()
    if (!validate()) return
    setSaving(true)
    try {
      await adminApi.createClass({
        department_id: Number(form.department_id),
        academic_year_id: Number(form.academic_year_id),
        year: form.year,
        section: form.section.trim().toUpperCase(),
        semester: Number(form.semester),
      })
      toast.success('Class created')
      setModalOpen(false)
      classes.refetch()
    } catch (err) {
      toast.error('Could not create class', readError(err))
    } finally {
      setSaving(false)
    }
  }

  const confirmDelete = async () => {
    setDeleting(true)
    try {
      await adminApi.removeClass(deleteTarget.id)
      toast.success('Class deleted')
      setDeleteTarget(null)
      classes.refetch()
    } catch (err) {
      toast.error('Could not delete', readError(err))
    } finally {
      setDeleting(false)
    }
  }

  return (
    <>
      <PageHeader title="Classes" subtitle="Class sections such as EEE II A">
        <button type="button" className="btn" onClick={openCreate} disabled={departmentOptions.length === 0}>
          <Plus size={15} /> Add class
        </button>
      </PageHeader>

      <div className="filters">
        <SearchInput value={search} onChange={setSearch} label="Search" placeholder="Search by class name" />
        <Select label="Department" value={departmentFilter} onChange={setDepartmentFilter}
          options={departmentOptions} placeholder="All departments" />
      </div>

      <PlainCard title={`${classes.data?.length ?? 0} class${(classes.data?.length ?? 0) === 1 ? '' : 'es'}`}>
        <AsyncSection
          loading={classes.loading}
          error={classes.error}
          onRetry={classes.refetch}
          isEmpty={(classes.data?.length ?? 0) === 0}
          emptyTitle="No classes yet"
          emptyMessage="Create a class to start enrolling students."
          emptyIcon={Users}
        >
          <div className="table-wrap">
            <table className="data responsive">
              <thead>
                <tr>
                  <th>Class</th>
                  <th>Department</th>
                  <th className="num">Year</th>
                  <th className="num">Section</th>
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
                    <td className="num" data-label="Year">{item.year}</td>
                    <td className="num" data-label="Section">{item.section}</td>
                    <td className="num" data-label="Semester">{item.semester}</td>
                    <td className="num" data-label="Students">{item.student_count}</td>
                    <td data-label="">
                      <button
                        type="button" className="btn ghost sm" onClick={() => setDeleteTarget(item)}
                        aria-label={`Delete ${item.class_name}`}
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
        title="Add class"
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <button type="button" className="btn secondary" onClick={() => setModalOpen(false)} disabled={saving}>Cancel</button>
            <button type="submit" form="class-form" className="btn" disabled={saving}>
              {saving && <span className="spinner" />} Create class
            </button>
          </>
        }
      >
        <form id="class-form" onSubmit={submit} noValidate>
          <Field label="Department" required error={errors.department_id}>
            <select className={`select ${errors.department_id ? 'invalid' : ''}`} value={form.department_id}
              onChange={(event) => setForm({ ...form, department_id: event.target.value })}>
              <option value="">Select department</option>
              {departmentOptions.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </Field>
          <Field label="Academic year" required error={errors.academic_year_id}>
            <select className={`select ${errors.academic_year_id ? 'invalid' : ''}`} value={form.academic_year_id}
              onChange={(event) => setForm({ ...form, academic_year_id: event.target.value })}>
              <option value="">Select academic year</option>
              {yearOptions.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </Field>
          <div className="grid cols-3" style={{ gap: 0, columnGap: 12 }}>
            <Field label="Year" required>
              <select className="select" value={form.year}
                onChange={(event) => setForm({ ...form, year: event.target.value })}>
                {YEARS.map((value) => (<option key={value} value={value}>{value}</option>))}
              </select>
            </Field>
            <Field label="Section" required error={errors.section} htmlFor="class-section">
              <input id="class-section" className={`input ${errors.section ? 'invalid' : ''}`} value={form.section}
                maxLength={4} onChange={(event) => setForm({ ...form, section: event.target.value.toUpperCase() })} />
            </Field>
            <Field label="Semester" required error={errors.semester} htmlFor="class-semester">
              <input id="class-semester" type="number" min="1" max="10"
                className={`input ${errors.semester ? 'invalid' : ''}`} value={form.semester}
                onChange={(event) => setForm({ ...form, semester: event.target.value })} />
            </Field>
          </div>
          <p className="xsmall muted">
            The class name is generated automatically, for example <strong>EEE II A</strong>.
          </p>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete class"
        message={`Delete ${deleteTarget?.class_name}? Classes that still have students cannot be deleted.`}
        confirmLabel="Delete"
        danger
        busy={deleting}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />
    </>
  )
}
