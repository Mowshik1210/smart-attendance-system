import { useState } from 'react'
import { Building2, Plus, Trash2 } from 'lucide-react'
import { adminApi } from '../../services/endpoints'
import { useApi, useDebounced } from '../../hooks/useApi'
import { readError } from '../../services/api'
import { Field, PageHeader, PlainCard, SearchInput } from '../../components/UI'
import { AsyncSection } from '../../components/States'
import Modal, { ConfirmDialog } from '../../components/Modal'
import { useToast } from '../../context/ToastContext'

export default function AdminDepartments() {
  const toast = useToast()
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebounced(search)
  const departments = useApi(
    () => adminApi.departments({ search: debouncedSearch || undefined }),
    [debouncedSearch],
  )

  const [modalOpen, setModalOpen] = useState(false)
  const [form, setForm] = useState({ name: '', code: '', description: '' })
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const validate = () => {
    const next = {}
    if (form.name.trim().length < 2) next.name = 'Enter the department name.'
    if (!form.code.trim()) next.code = 'Enter a short code, e.g. EEE.'
    setErrors(next)
    return Object.keys(next).length === 0
  }

  const submit = async (event) => {
    event.preventDefault()
    if (!validate()) return
    setSaving(true)
    try {
      await adminApi.createDepartment({
        name: form.name.trim(),
        code: form.code.trim().toUpperCase(),
        description: form.description || null,
      })
      toast.success('Department created')
      setModalOpen(false)
      setForm({ name: '', code: '', description: '' })
      departments.refetch()
    } catch (err) {
      toast.error('Could not create department', readError(err))
    } finally {
      setSaving(false)
    }
  }

  const confirmDelete = async () => {
    setDeleting(true)
    try {
      await adminApi.removeDepartment(deleteTarget.id)
      toast.success('Department deleted')
      setDeleteTarget(null)
      departments.refetch()
    } catch (err) {
      toast.error('Could not delete', readError(err))
    } finally {
      setDeleting(false)
    }
  }

  return (
    <>
      <PageHeader title="Departments" subtitle="Academic departments in the institution">
        <button
          type="button" className="btn"
          onClick={() => { setForm({ name: '', code: '', description: '' }); setErrors({}); setModalOpen(true) }}
        >
          <Plus size={15} /> Add department
        </button>
      </PageHeader>

      <div className="filters">
        <SearchInput value={search} onChange={setSearch} label="Search" placeholder="Search departments" />
      </div>

      <PlainCard title={`${departments.data?.length ?? 0} department${(departments.data?.length ?? 0) === 1 ? '' : 's'}`}>
        <AsyncSection
          loading={departments.loading}
          error={departments.error}
          onRetry={departments.refetch}
          isEmpty={(departments.data?.length ?? 0) === 0}
          emptyTitle="No departments yet"
          emptyMessage="Create a department before adding classes and subjects."
          emptyIcon={Building2}
        >
          <div className="table-wrap">
            <table className="data responsive">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Name</th>
                  <th>Description</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {(departments.data ?? []).map((item) => (
                  <tr key={item.id}>
                    <td data-label="Code" className="bold">{item.code}</td>
                    <td data-label="Name">{item.name}</td>
                    <td data-label="Description" className="small muted">{item.description ?? '—'}</td>
                    <td data-label="">
                      <button
                        type="button" className="btn ghost sm" onClick={() => setDeleteTarget(item)}
                        aria-label={`Delete ${item.name}`}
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
        title="Add department"
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <button type="button" className="btn secondary" onClick={() => setModalOpen(false)} disabled={saving}>Cancel</button>
            <button type="submit" form="department-form" className="btn" disabled={saving}>
              {saving && <span className="spinner" />} Create department
            </button>
          </>
        }
      >
        <form id="department-form" onSubmit={submit} noValidate>
          <Field label="Department name" required error={errors.name} htmlFor="department-name">
            <input id="department-name" className={`input ${errors.name ? 'invalid' : ''}`} value={form.name}
              placeholder="Electrical and Electronics Engineering"
              onChange={(event) => setForm({ ...form, name: event.target.value })} />
          </Field>
          <Field label="Code" required error={errors.code} hint="Short code used in class names, e.g. EEE." htmlFor="department-code">
            <input id="department-code" className={`input ${errors.code ? 'invalid' : ''}`} value={form.code}
              placeholder="EEE" maxLength={16}
              onChange={(event) => setForm({ ...form, code: event.target.value.toUpperCase() })} />
          </Field>
          <Field label="Description" htmlFor="department-description">
            <textarea id="department-description" className="textarea" value={form.description}
              onChange={(event) => setForm({ ...form, description: event.target.value })} />
          </Field>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete department"
        message={`Delete ${deleteTarget?.name}? Departments that still have students cannot be deleted.`}
        confirmLabel="Delete"
        danger
        busy={deleting}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />
    </>
  )
}
