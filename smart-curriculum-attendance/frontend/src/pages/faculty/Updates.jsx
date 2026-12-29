import { useMemo, useState } from 'react'
import { Megaphone, Plus, Trash2 } from 'lucide-react'
import { referenceApi, updateApi } from '../../services/endpoints'
import { useApi, useDebounced } from '../../hooks/useApi'
import { readError } from '../../services/api'
import { Field, PageHeader, PlainCard, SearchInput, Select } from '../../components/UI'
import { AsyncSection } from '../../components/States'
import Modal, { ConfirmDialog } from '../../components/Modal'
import { useToast } from '../../context/ToastContext'
import { useAuth } from '../../context/AuthContext'
import { PRIORITIES, formatDateTime, titleCase } from '../../utils/format'

const EMPTY_FORM = { title: '', content: '', target_class_id: '', priority: 'normal', expires_at: '' }

/** Shared by faculty and admin — admins may additionally target everyone. */
export default function Updates() {
  const toast = useToast()
  const { role } = useAuth()
  const [search, setSearch] = useState('')
  const [priorityFilter, setPriorityFilter] = useState('')
  const debouncedSearch = useDebounced(search)

  const classes = useApi(() => referenceApi.classes(), [])
  const updates = useApi(
    () =>
      updateApi.list({
        search: debouncedSearch || undefined,
        priority: priorityFilter || undefined,
      }),
    [debouncedSearch, priorityFilter],
  )

  const [modalOpen, setModalOpen] = useState(false)
  const [form, setForm] = useState(EMPTY_FORM)
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const classOptions = useMemo(
    () => (classes.data ?? []).map((item) => ({ value: String(item.id), label: item.class_name })),
    [classes.data],
  )

  const validate = () => {
    const next = {}
    if (form.title.trim().length < 3) next.title = 'Enter a title of at least 3 characters.'
    if (form.content.trim().length < 3) next.content = 'Enter the announcement text.'
    if (role === 'faculty' && !form.target_class_id) next.target_class_id = 'Select the class to notify.'
    setErrors(next)
    return Object.keys(next).length === 0
  }

  const submit = async (event) => {
    event.preventDefault()
    if (!validate()) return
    setSaving(true)
    try {
      await updateApi.create({
        title: form.title.trim(),
        content: form.content.trim(),
        target_class_id: form.target_class_id ? Number(form.target_class_id) : null,
        priority: form.priority,
        expires_at: form.expires_at ? `${form.expires_at}T23:59:59` : null,
      })
      toast.success('Update published', 'Targeted students have been notified.')
      setModalOpen(false)
      setForm(EMPTY_FORM)
      updates.refetch()
    } catch (err) {
      toast.error('Could not publish update', readError(err))
    } finally {
      setSaving(false)
    }
  }

  const confirmDelete = async () => {
    setDeleting(true)
    try {
      await updateApi.remove(deleteTarget.id)
      toast.success('Update deleted')
      setDeleteTarget(null)
      updates.refetch()
    } catch (err) {
      toast.error('Could not delete', readError(err))
    } finally {
      setDeleting(false)
    }
  }

  return (
    <>
      <PageHeader title="Academic Updates" subtitle="Publish announcements to a class or the whole institution">
        <button
          type="button"
          className="btn"
          onClick={() => {
            setForm(EMPTY_FORM)
            setErrors({})
            setModalOpen(true)
          }}
        >
          <Plus size={15} /> New update
        </button>
      </PageHeader>

      <div className="filters">
        <SearchInput value={search} onChange={setSearch} label="Search" placeholder="Search updates by title" />
        <Select
          label="Priority" value={priorityFilter} onChange={setPriorityFilter} placeholder="All priorities"
          options={PRIORITIES.map((value) => ({ value, label: titleCase(value) }))}
        />
      </div>

      <PlainCard title={`${updates.data?.length ?? 0} update${(updates.data?.length ?? 0) === 1 ? '' : 's'}`}>
        <AsyncSection
          loading={updates.loading}
          error={updates.error}
          onRetry={updates.refetch}
          isEmpty={(updates.data?.length ?? 0) === 0}
          emptyTitle="No academic updates."
          emptyMessage="Publish an announcement to notify students instantly."
          emptyIcon={Megaphone}
        >
          <div className="card-body">
            {(updates.data ?? []).map((item) => (
              <article className={`update-item ${item.priority}`} key={item.id}>
                <div className="flex-between flex-wrap">
                  <strong>{item.title}</strong>
                  <div className="flex-center">
                    <span className={`badge ${item.priority}`}>{titleCase(item.priority)}</span>
                    <button
                      type="button" className="btn ghost sm" onClick={() => setDeleteTarget(item)}
                      aria-label={`Delete ${item.title}`}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
                <p className="small" style={{ marginTop: 6 }}>{item.content}</p>
                <div className="xsmall muted" style={{ marginTop: 7 }}>
                  {item.author_name} · {item.target_label} · {formatDateTime(item.published_at)}
                  {item.expires_at ? ` · expires ${formatDateTime(item.expires_at)}` : ''}
                </div>
              </article>
            ))}
          </div>
        </AsyncSection>
      </PlainCard>

      <Modal
        open={modalOpen}
        title="Publish academic update"
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <button type="button" className="btn secondary" onClick={() => setModalOpen(false)} disabled={saving}>Cancel</button>
            <button type="submit" form="update-form" className="btn" disabled={saving}>
              {saving && <span className="spinner" />} Publish
            </button>
          </>
        }
      >
        <form id="update-form" onSubmit={submit} noValidate>
          <Field label="Title" required error={errors.title} htmlFor="update-title">
            <input
              id="update-title" className={`input ${errors.title ? 'invalid' : ''}`} value={form.title}
              placeholder="e.g. Internal Assessment II schedule"
              onChange={(event) => setForm({ ...form, title: event.target.value })}
            />
          </Field>
          <Field label="Announcement" required error={errors.content} htmlFor="update-content">
            <textarea
              id="update-content" className={`textarea ${errors.content ? 'invalid' : ''}`} value={form.content}
              placeholder="Write the full announcement here"
              onChange={(event) => setForm({ ...form, content: event.target.value })}
            />
          </Field>
          <Field
            label="Target class"
            required={role === 'faculty'}
            error={errors.target_class_id}
            hint={role === 'admin' ? 'Leave empty to notify every student.' : undefined}
          >
            <select
              className={`select ${errors.target_class_id ? 'invalid' : ''}`}
              value={form.target_class_id}
              onChange={(event) => setForm({ ...form, target_class_id: event.target.value })}
            >
              <option value="">{role === 'admin' ? 'All students' : 'Select class'}</option>
              {classOptions.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </Field>
          <Field label="Priority">
            <select
              className="select" value={form.priority}
              onChange={(event) => setForm({ ...form, priority: event.target.value })}
            >
              {PRIORITIES.map((value) => (
                <option key={value} value={value}>{titleCase(value)}</option>
              ))}
            </select>
          </Field>
          <Field label="Expires on (optional)" hint="After this date the update is hidden from students." htmlFor="update-expiry">
            <input
              id="update-expiry" type="date" className="input" value={form.expires_at}
              onChange={(event) => setForm({ ...form, expires_at: event.target.value })}
            />
          </Field>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete update"
        message={`Delete "${deleteTarget?.title}"? Students will no longer see this announcement.`}
        confirmLabel="Delete"
        danger
        busy={deleting}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />
    </>
  )
}
