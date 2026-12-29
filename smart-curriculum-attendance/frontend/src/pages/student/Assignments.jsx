import { useMemo, useState } from 'react'
import { CalendarClock, ClipboardList, Paperclip } from 'lucide-react'
import { studentApi } from '../../services/endpoints'
import { useApi, useDebounced } from '../../hooks/useApi'
import { PageHeader, PlainCard, SearchInput } from '../../components/UI'
import { AsyncSection } from '../../components/States'
import { ASSIGNMENT_LABEL, assignmentDueLabel, formatDate } from '../../utils/format'

const FILTERS = [
  { value: '', label: 'All' },
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'due_soon', label: 'Due soon' },
  { value: 'overdue', label: 'Overdue' },
]

export default function StudentAssignments() {
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('')
  const debouncedSearch = useDebounced(search)

  const { data, loading, error, refetch } = useApi(
    () => studentApi.assignments({ search: debouncedSearch || undefined }),
    [debouncedSearch],
  )

  const rows = useMemo(() => {
    const items = data ?? []
    return filter ? items.filter((item) => item.status === filter) : items
  }, [data, filter])

  const counts = useMemo(() => {
    const items = data ?? []
    return {
      upcoming: items.filter((item) => item.status === 'upcoming').length,
      due_soon: items.filter((item) => item.status === 'due_soon').length,
      overdue: items.filter((item) => item.status === 'overdue').length,
    }
  }, [data])

  return (
    <>
      <PageHeader
        title="Assignments"
        subtitle="Assignments published by your faculty for your class"
      />

      <div className="filters">
        <SearchInput value={search} onChange={setSearch} label="Search assignments" placeholder="Search by title" />
        <div className="field">
          <label htmlFor="assignment-status">Status</label>
          <div className="chip-row" id="assignment-status">
            {FILTERS.map((option) => (
              <button
                key={option.value}
                type="button"
                className={`chip ${filter === option.value ? 'active' : ''}`}
                onClick={() => setFilter(option.value)}
              >
                {option.label}
                {option.value && counts[option.value] ? ` (${counts[option.value]})` : ''}
              </button>
            ))}
          </div>
        </div>
      </div>

      <PlainCard title={`${rows.length} assignment${rows.length === 1 ? '' : 's'}`}>
        <AsyncSection
          loading={loading}
          error={error}
          onRetry={refetch}
          isEmpty={rows.length === 0}
          emptyTitle="No assignments available."
          emptyMessage={
            search || filter
              ? 'No assignments match your current filters.'
              : 'When your faculty publishes an assignment it will appear here.'
          }
          emptyIcon={ClipboardList}
        >
          <div className="card-body">
            {rows.map((item) => (
              <article className="list-row" key={item.id}>
                <div className="grow">
                  <div className="flex-center flex-wrap">
                    <span className="list-title">{item.title}</span>
                    <span className={`badge ${item.status}`}>{ASSIGNMENT_LABEL[item.status]}</span>
                  </div>
                  <div className="list-meta">
                    {item.subject_name} ({item.subject_code}) · {item.faculty_name}
                  </div>
                  {item.description && (
                    <p className="small muted" style={{ marginTop: 6 }}>{item.description}</p>
                  )}
                  {item.attachment_url && (
                    <a
                      className="xsmall flex-center"
                      style={{ marginTop: 6 }}
                      href={item.attachment_url}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <Paperclip size={13} /> Reference material
                    </a>
                  )}
                </div>
                <div className="right nowrap">
                  <div className="flex-center xsmall muted" style={{ justifyContent: 'flex-end' }}>
                    <CalendarClock size={13} /> {formatDate(item.due_date)}
                  </div>
                  <div className="xsmall bold" style={{ marginTop: 3 }}>{assignmentDueLabel(item)}</div>
                </div>
              </article>
            ))}
          </div>
        </AsyncSection>
      </PlainCard>

      <p className="xsmall muted mt">
        This portal shows assignment details only. Submit your work as instructed by your faculty —
        online submission is not part of this release.
      </p>
    </>
  )
}
