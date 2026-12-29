import { useState } from 'react'
import { CalendarRange, CheckCircle2, Plus } from 'lucide-react'
import { adminApi } from '../../services/endpoints'
import { useApi } from '../../hooks/useApi'
import { readError } from '../../services/api'
import { Field, PageHeader, PlainCard } from '../../components/UI'
import { AsyncSection } from '../../components/States'
import Modal from '../../components/Modal'
import { useToast } from '../../context/ToastContext'
import { formatDate } from '../../utils/format'

export default function AdminAcademicYears() {
  const toast = useToast()
  const years = useApi(() => adminApi.academicYears(), [])

  const [modalOpen, setModalOpen] = useState(false)
  const [form, setForm] = useState({ name: '', start_date: '', end_date: '', is_current: false })
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const [activating, setActivating] = useState(null)

  const validate = () => {
    const next = {}
    if (form.name.trim().length < 4) next.name = 'Enter a name such as 2025-2026.'
    if (!form.start_date) next.start_date = 'Choose a start date.'
    if (!form.end_date) next.end_date = 'Choose an end date.'
    else if (form.start_date && form.end_date <= form.start_date) {
      next.end_date = 'The end date must be after the start date.'
    }
    setErrors(next)
    return Object.keys(next).length === 0
  }

  const submit = async (event) => {
    event.preventDefault()
    if (!validate()) return
    setSaving(true)
    try {
      await adminApi.createAcademicYear({
        name: form.name.trim(),
        start_date: form.start_date,
        end_date: form.end_date,
        is_current: form.is_current,
      })
      toast.success('Academic year created')
      setModalOpen(false)
      setForm({ name: '', start_date: '', end_date: '', is_current: false })
      years.refetch()
    } catch (err) {
      toast.error('Could not create academic year', readError(err))
    } finally {
      setSaving(false)
    }
  }

  const setCurrent = async (year) => {
    setActivating(year.id)
    try {
      await adminApi.setCurrentYear(year.id)
      toast.success(`${year.name} is now the current academic year`)
      years.refetch()
    } catch (err) {
      toast.error('Could not update', readError(err))
    } finally {
      setActivating(null)
    }
  }

  return (
    <>
      <PageHeader title="Academic Years" subtitle="Define the academic calendar used across the institution">
        <button
          type="button" className="btn"
          onClick={() => { setErrors({}); setModalOpen(true) }}
        >
          <Plus size={15} /> Add academic year
        </button>
      </PageHeader>

      <PlainCard title={`${years.data?.length ?? 0} academic year${(years.data?.length ?? 0) === 1 ? '' : 's'}`}>
        <AsyncSection
          loading={years.loading}
          error={years.error}
          onRetry={years.refetch}
          isEmpty={(years.data?.length ?? 0) === 0}
          emptyTitle="No academic years yet"
          emptyMessage="Create an academic year before adding classes."
          emptyIcon={CalendarRange}
        >
          <div className="table-wrap">
            <table className="data responsive">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Start date</th>
                  <th>End date</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {(years.data ?? []).map((year) => (
                  <tr key={year.id}>
                    <td data-label="Name" className="bold">{year.name}</td>
                    <td data-label="Start date">{formatDate(year.start_date)}</td>
                    <td data-label="End date">{formatDate(year.end_date)}</td>
                    <td data-label="Status">
                      {year.is_current ? (
                        <span className="badge safe"><CheckCircle2 size={12} /> Current</span>
                      ) : (
                        <span className="badge low">Inactive</span>
                      )}
                    </td>
                    <td data-label="">
                      {!year.is_current && (
                        <button
                          type="button" className="btn secondary sm"
                          onClick={() => setCurrent(year)} disabled={activating === year.id}
                        >
                          {activating === year.id ? <span className="spinner dark" /> : null} Set as current
                        </button>
                      )}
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
        title="Add academic year"
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <button type="button" className="btn secondary" onClick={() => setModalOpen(false)} disabled={saving}>Cancel</button>
            <button type="submit" form="year-form" className="btn" disabled={saving}>
              {saving && <span className="spinner" />} Create
            </button>
          </>
        }
      >
        <form id="year-form" onSubmit={submit} noValidate>
          <Field label="Name" required error={errors.name} htmlFor="year-name">
            <input id="year-name" className={`input ${errors.name ? 'invalid' : ''}`} value={form.name}
              placeholder="2026-2027" onChange={(event) => setForm({ ...form, name: event.target.value })} />
          </Field>
          <div className="grid cols-2" style={{ gap: 0, columnGap: 12 }}>
            <Field label="Start date" required error={errors.start_date} htmlFor="year-start">
              <input id="year-start" type="date" className={`input ${errors.start_date ? 'invalid' : ''}`}
                value={form.start_date} onChange={(event) => setForm({ ...form, start_date: event.target.value })} />
            </Field>
            <Field label="End date" required error={errors.end_date} htmlFor="year-end">
              <input id="year-end" type="date" className={`input ${errors.end_date ? 'invalid' : ''}`}
                value={form.end_date} onChange={(event) => setForm({ ...form, end_date: event.target.value })} />
            </Field>
          </div>
          <label className="flex-center small" style={{ gap: 8, cursor: 'pointer' }}>
            <input type="checkbox" checked={form.is_current}
              onChange={(event) => setForm({ ...form, is_current: event.target.checked })} />
            Make this the current academic year
          </label>
        </form>
      </Modal>
    </>
  )
}
