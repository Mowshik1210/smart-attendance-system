import { useMemo, useState } from 'react'
import { CalendarDays, Plus, Trash2 } from 'lucide-react'
import { activityApi, facultyApi } from '../../services/endpoints'
import { useApi, useDebounced } from '../../hooks/useApi'
import { readError } from '../../services/api'
import { Field, PageHeader, PlainCard, SearchInput, Select } from '../../components/UI'
import { AsyncSection } from '../../components/States'
import Modal, { ConfirmDialog } from '../../components/Modal'
import { useToast } from '../../context/ToastContext'
import { ACTIVITY_TYPES, formatDate, titleCase, todayISO } from '../../utils/format'

const EMPTY_FORM = {
  class_id: '', subject_id: '', title: '', description: '',
  activity_type: 'lecture', activity_date: '',
}

export default function FacultyActivities() {
  const toast = useToast()
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const debouncedSearch = useDebounced(search)

  const teaching = useApi(() => facultyApi.teachingMap(), [])
  const activities = useApi(
    () =>
      activityApi.list({
        search: debouncedSearch || undefined,
        activity_type: typeFilter || undefined,
      }),
    [debouncedSearch, typeFilter],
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

  const openCreate = () => {
    setEditing(null)
    setForm({ ...EMPTY_FORM, activity_date: todayISO() })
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
      activity_type: item.activity_type,
      activity_date: item.activity_date,
    })
    setErrors({})
    setModalOpen(true)
  }

  const validate = () => {
    const next = {}
    if (!editing && !form.class_id) next.class_id = 'Select a class.'
    if (!editing && !form.subject_id) next.subject_id = 'Select a subject.'
    if (!form.title.trim() || form.title.trim().length < 3) next.title = 'Enter a title of at least 3 characters.'
    if (!form.activity_date) next.activity_date = 'Choose a date.'
    setErrors(next)
    return Object.keys(next).length === 0
  }

  const submit = async (event) => {
    event.preventDefault()
    if (!validate()) return
    setSaving(true)
    try {
      if (editing) {
        await activityApi.update(editing.id, {
          title: form.title.trim(),
          description: form.description || null,
          activity_type: form.activity_type,
          activity_date: form.activity_date,
        })
        toast.success('Activity updated')
      } else {
        await activityApi.create({
          class_id: Number(form.class_id),
          subject_id: Number(form.subject_id),
          title: form.title.trim(),
          description: form.description || null,
          activity_type: form.activity_type,
          activity_date: form.activity_date,
        })
        toast.success('Activity added', 'Students in the class have been notified.')
      }
      setModalOpen(false)
      activities.refetch()
    } catch (err) {
      toast.error('Could not save activity', readError(err))
    } finally {
      setSaving(false)
    }
  }

  const confirmDelete = async () => {
    setDeleting(true)
    try {
      await activityApi.remove(deleteTarget.id)
      toast.success('Activity deleted')
      setDeleteTarget(null)
      activities.refetch()
    } catch (err) {
      toast.error('Could not delete', readError(err))
    } finally {
      setDeleting(false)
    }
  }

  return (
    <>
      <PageHeader title="Curriculum Activities" subtitle="Schedule lectures, labs, seminars, assessments and events">
        <button type="button" className="btn" onClick={openCreate} disabled={classOptions.length === 0}>
          <Plus size={15} /> New activity
        </button>
      </PageHeader>

      <div className="filters">
        <SearchInput value={search} onChange={setSearch} label="Search" placeholder="Search activities by title" />
        <Select
          label="Type" value={typeFilter} onChange={setTypeFilter} placeholder="All types"
          options={ACTIVITY_TYPES.map((value) => ({ value, label: titleCase(value) }))}
        />
      </div>

      <PlainCard title={`${activities.data?.length ?? 0} activit${(activities.data?.length ?? 0) === 1 ? 'y' : 'ies'}`}>
        <AsyncSection
          loading={activities.loading}
          error={activities.error}
          onRetry={activities.refetch}
          isEmpty={(activities.data?.length ?? 0) === 0}
          emptyTitle="No activities yet."
          emptyMessage="Add a curriculum activity so your students know what is coming."
          emptyIcon={CalendarDays}
        >
          <div className="table-wrap">
            <table className="data responsive">
              <thead>
                <tr>
                  <th>Activity</th>
                  <th>Type</th>
                  <th>Subject</th>
                  <th>Class</th>
                  <th>Date</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {(activities.data ?? []).map((item) => (
                  <tr key={item.id}>
                    <td data-label="Activity">
                      <div className="bold">{item.title}</div>
                      {item.description && (
                        <div className="xsmall muted truncate" style={{ maxWidth: 320 }}>{item.description}</div>
                      )}
                    </td>
                    <td data-label="Type"><span className="badge">{titleCase(item.activity_type)}</span></td>
                    <td data-label="Subject">{item.subject_name}</td>
                    <td data-label="Class">{item.class_name}</td>
                    <td data-label="Date" className="nowrap">{formatDate(item.activity_date)}</td>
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
        title={editing ? 'Edit activity' : 'New curriculum activity'}
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <button type="button" className="btn secondary" onClick={() => setModalOpen(false)} disabled={saving}>Cancel</button>
            <button type="submit" form="activity-form" className="btn" disabled={saving}>
              {saving && <span className="spinner" />} {editing ? 'Save changes' : 'Add activity'}
            </button>
          </>
        }
      >
        <form id="activity-form" onSubmit={submit} noValidate>
          {!editing && (
            <>
              <Field label="Class" required error={errors.class_id}>
                <select
                  className={`select ${errors.class_id ? 'invalid' : ''}`} value={form.class_id}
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
                  className={`select ${errors.subject_id ? 'invalid' : ''}`} value={form.subject_id}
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
          <Field label="Title" required error={errors.title} htmlFor="activity-title">
            <input
              id="activity-title" className={`input ${errors.title ? 'invalid' : ''}`} value={form.title}
              placeholder="e.g. Logic gates laboratory session"
              onChange={(event) => setForm({ ...form, title: event.target.value })}
            />
          </Field>
          <Field label="Activity type" required>
            <select
              className="select" value={form.activity_type}
              onChange={(event) => setForm({ ...form, activity_type: event.target.value })}
            >
              {ACTIVITY_TYPES.map((value) => (
                <option key={value} value={value}>{titleCase(value)}</option>
              ))}
            </select>
          </Field>
          <Field label="Date" required error={errors.activity_date} htmlFor="activity-date">
            <input
              id="activity-date" type="date" className={`input ${errors.activity_date ? 'invalid' : ''}`}
              value={form.activity_date}
              onChange={(event) => setForm({ ...form, activity_date: event.target.value })}
            />
          </Field>
          <Field label="Description" htmlFor="activity-description">
            <textarea
              id="activity-description" className="textarea" value={form.description}
              placeholder="Briefly describe the activity"
              onChange={(event) => setForm({ ...form, description: event.target.value })}
            />
          </Field>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete activity"
        message={`Delete "${deleteTarget?.title}"? This cannot be undone.`}
        confirmLabel="Delete"
        danger
        busy={deleting}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />
    </>
  )
}
