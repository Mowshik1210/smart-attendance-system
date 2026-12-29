import { useMemo, useState } from 'react'
import { ClipboardList, Plus, Trash2 } from 'lucide-react'
import { assignmentApi, facultyApi } from '../../services/endpoints'
import { useApi, useDebounced } from '../../hooks/useApi'
import { readError } from '../../services/api'
import { Field, PageHeader, PlainCard, SearchInput, Select } from '../../components/UI'
import { AsyncSection } from '../../components/States'
import Modal, { ConfirmDialog } from '../../components/Modal'
import { useToast } from '../../context/ToastContext'
import { ASSIGNMENT_LABEL, formatDate, todayISO } from '../../utils/format'

const EMPTY_FORM = { class_id: '', subject_id: '', title: '', description: '', due_date: '', attachment_url: '' }

export default function FacultyAssignments() {
  const toast = useToast()
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const debouncedSearch = useDebounced(search)

  const teaching = useApi(() => facultyApi.teachingMap(), [])
  const assignments = useApi(
    () => assignmentApi.list({ search: debouncedSearch || undefined }),
    [debouncedSearch],
  )

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const classOptions = useMemo(() => {
    const map = new Map()
    ;(teaching.data ?? []).forEach((item) => map.set(item.class_id, item.class_name))
    return Array.from(map, ([value, label]) => ({ value: String(value), label }))
  }, [teaching.data])

  const subjectOptions = useMemo(() => {
    if (!form.class_id) return []
    return (teaching.data ?? [])
      .filter((item) => String(item.class_id) === String(form.class_id))
      .map((item) => ({ value: String(item.subject_id), label: `${item.subject_name} (${item.subject_code})` }))
  }, [teaching.data, form.class_id])

  const rows = useMemo(() => {
    const items = assignments.data ?? []
    return statusFilter ? items.filter((item) => item.status === statusFilter) : items
  }, [assignments.data, statusFilter])

  const openCreate = () => {
    setEditing(null)
    setForm({ ...EMPTY_FORM, due_date: todayISO() })
    setErrors({})
    setModalOpen(true)
  }

  const openEdit = (item) => {
    setEditing(item)
    setForm({
      class_id: String(item.class_id),
      subject_id: String(item.subject_id),
      title: item.title,
      description: item.description ?? '',
      due_date: item.due_date,
      attachment_url: item.attachment_url ?? '',
    })
    setErrors({})
    setModalOpen(true)
  }

  const validate = () => {
    const next = {}
    if (!editing && !form.class_id) next.class_id = 'Select a class.'
    if (!editing && !form.subject_id) next.subject_id = 'Select a subject.'
    if (!form.title.trim() || form.title.trim().length < 3) next.title = 'Enter a title of at least 3 characters.'
    if (!form.due_date) next.due_date = 'Choose a due date.'
    setErrors(next)
    return Object.keys(next).length === 0
  }

  const submit = async (event) => {
    event.preventDefault()
    if (!validate()) return
    setSaving(true)
    try {
      if (editing) {
        await assignmentApi.update(editing.id, {
          title: form.title.trim(),
          description: form.description || null,
          due_date: form.due_date,
          attachment_url: form.attachment_url || null,
        })
        toast.success('Assignment updated')
      } else {
        await assignmentApi.create({
          class_id: Number(form.class_id),
          subject_id: Number(form.subject_id),
          title: form.title.trim(),
          description: form.description || null,
          due_date: form.due_date,
          attachment_url: form.attachment_url || null,
        })
        toast.success('Assignment published', 'Students in the class have been notified.')
      }
      setModalOpen(false)
      assignments.refetch()
    } catch (err) {
      toast.error('Could not save assignment', readError(err))
    } finally {
      setSaving(false)
    }
  }

  const confirmDelete = async () => {
    setDeleting(true)
    try {
      await assignmentApi.remove(deleteTarget.id)
      toast.success('Assignment deleted')
      setDeleteTarget(null)
      assignments.refetch()
    } catch (err) {
      toast.error('Could not delete', readError(err))
    } finally {
      setDeleting(false)
    }
  }

  return (
    <>
      <PageHeader title="Assignments" subtitle="Publish and manage assignments for your classes">
        <button type="button" className="btn" onClick={openCreate} disabled={classOptions.length === 0}>
          <Plus size={15} /> New assignment
        </button>
      </PageHeader>

      <div className="filters">
        <SearchInput value={search} onChange={setSearch} label="Search" placeholder="Search assignments by title" />
        <Select
          label="Status" value={statusFilter} onChange={setStatusFilter} placeholder="All statuses"
          options={[
            { value: 'upcoming', label: 'Upcoming' },
            { value: 'due_soon', label: 'Due soon' },
            { value: 'overdue', label: 'Overdue' },
          ]}
        />
      </div>

      <PlainCard title={`${rows.length} assignment${rows.length === 1 ? '' : 's'}`}>
        <AsyncSection
          loading={assignments.loading}
          error={assignments.error}
          onRetry={assignments.refetch}
          isEmpty={rows.length === 0}
          emptyTitle="No assignments yet."
          emptyMessage="Publish an assignment and every student in the class is notified instantly."
          emptyIcon={ClipboardList}
        >
          <div className="table-wrap">
            <table className="data responsive">
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Subject</th>
                  <th>Class</th>
                  <th>Due date</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((item) => (
                  <tr key={item.id}>
                    <td data-label="Title">
                      <div className="bold">{item.title}</div>
                      {item.description && (
                        <div className="xsmall muted truncate" style={{ maxWidth: 340 }}>{item.description}</div>
                      )}
                    </td>
                    <td data-label="Subject">{item.subject_name}</td>
                    <td data-label="Class">{item.class_name}</td>
                    <td data-label="Due date" className="nowrap">{formatDate(item.due_date)}</td>
                    <td data-label="Status"><span className={`badge ${item.status}`}>{ASSIGNMENT_LABEL[item.status]}</span></td>
                    <td data-label="">
                      <div className="btn-group">
                        <button type="button" className="btn secondary sm" onClick={() => openEdit(item)}>Edit</button>
                        <button
                          type="button" className="btn ghost sm" onClick={() => setDeleteTarget(item)}
                          aria-label={`Delete ${item.title}`}
                        >
                          <Trash2 size={14} />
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
        title={editing ? 'Edit assignment' : 'New assignment'}
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <button type="button" className="btn secondary" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancel
            </button>
            <button type="submit" form="assignment-form" className="btn" disabled={saving}>
              {saving && <span className="spinner" />} {editing ? 'Save changes' : 'Publish assignment'}
            </button>
          </>
        }
      >
        <form id="assignment-form" onSubmit={submit} noValidate>
          {!editing && (
            <>
              <Field label="Class" required error={errors.class_id}>
                <select
                  className={`select ${errors.class_id ? 'invalid' : ''}`}
                  value={form.class_id}
                  onChange={(event) => setForm({ ...form, class_id: event.target.value, subject_id: '' })}
                >
                  <option value="">Select class</option>
                  {classOptions.map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
              </Field>
              <Field label="Subject" required error={errors.subject_id}>
                <select
                  className={`select ${errors.subject_id ? 'invalid' : ''}`}
                  value={form.subject_id}
                  disabled={!form.class_id}
                  onChange={(event) => setForm({ ...form, subject_id: event.target.value })}
                >
                  <option value="">{form.class_id ? 'Select subject' : 'Select a class first'}</option>
                  {subjectOptions.map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
              </Field>
            </>
          )}
          <Field label="Title" required error={errors.title} htmlFor="assignment-title">
            <input
              id="assignment-title" className={`input ${errors.title ? 'invalid' : ''}`} value={form.title}
              placeholder="e.g. Design a 4-bit counter"
              onChange={(event) => setForm({ ...form, title: event.target.value })}
            />
          </Field>
          <Field label="Description" htmlFor="assignment-description">
            <textarea
              id="assignment-description" className="textarea" value={form.description}
              placeholder="What should students do?"
              onChange={(event) => setForm({ ...form, description: event.target.value })}
            />
          </Field>
          <Field label="Due date" required error={errors.due_date} htmlFor="assignment-due">
            <input
              id="assignment-due" type="date" className={`input ${errors.due_date ? 'invalid' : ''}`}
              value={form.due_date} onChange={(event) => setForm({ ...form, due_date: event.target.value })}
            />
          </Field>
          <Field label="Reference link (optional)" hint="A link to notes or reference material." htmlFor="assignment-url">
            <input
              id="assignment-url" className="input" value={form.attachment_url} placeholder="https://…"
              onChange={(event) => setForm({ ...form, attachment_url: event.target.value })}
            />
          </Field>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete assignment"
        message={`Delete "${deleteTarget?.title}"? Students will no longer see it. This cannot be undone.`}
        confirmLabel="Delete"
        danger
        busy={deleting}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />
    </>
  )
}
