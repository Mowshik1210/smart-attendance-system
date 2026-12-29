import { useMemo, useState } from 'react'
import { BookOpen, Plus } from 'lucide-react'
import { adminApi } from '../../services/endpoints'
import { useApi, useDebounced } from '../../hooks/useApi'
import { readError } from '../../services/api'
import { Field, PageHeader, PlainCard, SearchInput, Select } from '../../components/UI'
import { AsyncSection } from '../../components/States'
import Modal from '../../components/Modal'
import { useToast } from '../../context/ToastContext'

const EMPTY_FORM = {
  subject_code: '', subject_name: '', credits: '3', semester: '3', department_id: '', is_active: true,
}

export default function AdminSubjects() {
  const toast = useToast()
  const [search, setSearch] = useState('')
  const [departmentFilter, setDepartmentFilter] = useState('')
  const [semesterFilter, setSemesterFilter] = useState('')
  const debouncedSearch = useDebounced(search)

  const departments = useApi(() => adminApi.departments(), [])
  const subjects = useApi(
    () =>
      adminApi.subjects({
        search: debouncedSearch || undefined,
        department_id: departmentFilter || undefined,
        semester: semesterFilter || undefined,
      }),
    [debouncedSearch, departmentFilter, semesterFilter],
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
    setForm({ ...EMPTY_FORM, department_id: departmentOptions[0]?.value ?? '' })
    setErrors({})
    setModalOpen(true)
  }

  const openEdit = (subject) => {
    setEditing(subject)
    setForm({
      subject_code: subject.subject_code,
      subject_name: subject.subject_name,
      credits: String(subject.credits),
      semester: String(subject.semester),
      department_id: subject.department_id ? String(subject.department_id) : '',
      is_active: subject.is_active,
    })
    setErrors({})
    setModalOpen(true)
  }

  const validate = () => {
    const next = {}
    if (!editing && form.subject_code.trim().length < 2) next.subject_code = 'Enter the subject code.'
    if (form.subject_name.trim().length < 2) next.subject_name = 'Enter the subject name.'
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
      const payload = {
        subject_name: form.subject_name.trim(),
        credits: Number(form.credits) || 0,
        semester: Number(form.semester),
        department_id: form.department_id ? Number(form.department_id) : null,
        is_active: form.is_active,
      }
      if (editing) {
        await adminApi.updateSubject(editing.id, payload)
        toast.success('Subject updated')
      } else {
        await adminApi.createSubject({ ...payload, subject_code: form.subject_code.trim().toUpperCase() })
        toast.success('Subject created')
      }
      setModalOpen(false)
      subjects.refetch()
    } catch (err) {
      toast.error('Could not save subject', readError(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <PageHeader title="Subjects" subtitle="Curriculum subjects offered by each department">
        <button type="button" className="btn" onClick={openCreate}>
          <Plus size={15} /> Add subject
        </button>
      </PageHeader>

      <div className="filters">
        <SearchInput value={search} onChange={setSearch} label="Search" placeholder="Search by name or code" />
        <Select label="Department" value={departmentFilter} onChange={setDepartmentFilter}
          options={departmentOptions} placeholder="All departments" />
        <Select
          label="Semester" value={semesterFilter} onChange={setSemesterFilter} placeholder="All semesters"
          options={Array.from({ length: 8 }, (_, index) => ({
            value: String(index + 1), label: `Semester ${index + 1}`,
          }))}
        />
      </div>

      <PlainCard title={`${subjects.data?.length ?? 0} subject${(subjects.data?.length ?? 0) === 1 ? '' : 's'}`}>
        <AsyncSection
          loading={subjects.loading}
          error={subjects.error}
          onRetry={subjects.refetch}
          isEmpty={(subjects.data?.length ?? 0) === 0}
          emptyTitle="No subjects yet"
          emptyMessage="Add subjects before assigning them to faculty."
          emptyIcon={BookOpen}
        >
          <div className="table-wrap">
            <table className="data responsive">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Subject</th>
                  <th className="num">Credits</th>
                  <th className="num">Semester</th>
                  <th>Department</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {(subjects.data ?? []).map((subject) => (
                  <tr key={subject.id}>
                    <td data-label="Code" className="bold">{subject.subject_code}</td>
                    <td data-label="Subject">{subject.subject_name}</td>
                    <td className="num" data-label="Credits">{subject.credits}</td>
                    <td className="num" data-label="Semester">{subject.semester}</td>
                    <td data-label="Department">{subject.department_name ?? '—'}</td>
                    <td data-label="Status">
                      <span className={`badge ${subject.is_active ? 'safe' : 'low'}`}>
                        {subject.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td data-label="">
                      <button type="button" className="btn secondary sm" onClick={() => openEdit(subject)}>Edit</button>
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
        title={editing ? `Edit ${editing.subject_code}` : 'Add subject'}
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <button type="button" className="btn secondary" onClick={() => setModalOpen(false)} disabled={saving}>Cancel</button>
            <button type="submit" form="subject-form" className="btn" disabled={saving}>
              {saving && <span className="spinner" />} {editing ? 'Save changes' : 'Create subject'}
            </button>
          </>
        }
      >
        <form id="subject-form" onSubmit={submit} noValidate>
          <Field label="Subject code" required={!editing} error={errors.subject_code} htmlFor="subject-code">
            <input id="subject-code" className={`input ${errors.subject_code ? 'invalid' : ''}`}
              value={form.subject_code} disabled={Boolean(editing)} placeholder="EE23301"
              onChange={(event) => setForm({ ...form, subject_code: event.target.value.toUpperCase() })} />
          </Field>
          <Field label="Subject name" required error={errors.subject_name} htmlFor="subject-name">
            <input id="subject-name" className={`input ${errors.subject_name ? 'invalid' : ''}`}
              value={form.subject_name} placeholder="Digital Electronics"
              onChange={(event) => setForm({ ...form, subject_name: event.target.value })} />
          </Field>
          <div className="grid cols-2" style={{ gap: 0, columnGap: 12 }}>
            <Field label="Credits" htmlFor="subject-credits">
              <input id="subject-credits" type="number" min="0" max="12" className="input" value={form.credits}
                onChange={(event) => setForm({ ...form, credits: event.target.value })} />
            </Field>
            <Field label="Semester" required error={errors.semester} htmlFor="subject-semester">
              <input id="subject-semester" type="number" min="1" max="10"
                className={`input ${errors.semester ? 'invalid' : ''}`} value={form.semester}
                onChange={(event) => setForm({ ...form, semester: event.target.value })} />
            </Field>
          </div>
          <Field label="Department">
            <select className="select" value={form.department_id}
              onChange={(event) => setForm({ ...form, department_id: event.target.value })}>
              <option value="">Not assigned</option>
              {departmentOptions.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </Field>
          <label className="flex-center small" style={{ gap: 8, cursor: 'pointer' }}>
            <input type="checkbox" checked={form.is_active}
              onChange={(event) => setForm({ ...form, is_active: event.target.checked })} />
            Subject is active and can be scheduled
          </label>
        </form>
      </Modal>
    </>
  )
}
