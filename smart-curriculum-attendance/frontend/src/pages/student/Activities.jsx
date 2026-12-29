import { useMemo, useState } from 'react'
import { CalendarDays } from 'lucide-react'
import { studentApi } from '../../services/endpoints'
import { useApi, useDebounced } from '../../hooks/useApi'
import { PageHeader, PlainCard, SearchInput, Select } from '../../components/UI'
import { AsyncSection } from '../../components/States'
import { ACTIVITY_TYPES, formatDate, titleCase } from '../../utils/format'

export default function StudentActivities() {
  const [search, setSearch] = useState('')
  const [type, setType] = useState('')
  const debouncedSearch = useDebounced(search)

  const { data, loading, error, refetch } = useApi(
    () =>
      studentApi.activities({
        search: debouncedSearch || undefined,
        activity_type: type || undefined,
      }),
    [debouncedSearch, type],
  )

  const grouped = useMemo(() => {
    const items = data ?? []
    const map = new Map()
    items.forEach((item) => {
      const key = item.activity_date
      if (!map.has(key)) map.set(key, [])
      map.get(key).push(item)
    })
    return Array.from(map.entries())
  }, [data])

  return (
    <>
      <PageHeader
        title="Curriculum Activities"
        subtitle="Lectures, laboratories, seminars, assessments and events for your class"
      />

      <div className="filters">
        <SearchInput value={search} onChange={setSearch} label="Search activities" placeholder="Search by title" />
        <Select
          label="Activity type"
          value={type}
          onChange={setType}
          placeholder="All types"
          options={ACTIVITY_TYPES.map((value) => ({ value, label: titleCase(value) }))}
        />
      </div>

      <PlainCard title={`${data?.length ?? 0} activit${(data?.length ?? 0) === 1 ? 'y' : 'ies'}`}>
        <AsyncSection
          loading={loading}
          error={error}
          onRetry={refetch}
          isEmpty={grouped.length === 0}
          emptyTitle="No activities available."
          emptyMessage="Curriculum activities scheduled by your faculty will appear here."
          emptyIcon={CalendarDays}
        >
          <div className="card-body">
            <div className="timeline">
              {grouped.map(([date, items]) => (
                <div className="timeline-item" key={date}>
                  <div className="timeline-date">{formatDate(date)}</div>
                  {items.map((item) => (
                    <div key={item.id} style={{ marginTop: 6 }}>
                      <div className="flex-center flex-wrap">
                        <strong className="small">{item.title}</strong>
                        <span className="badge">{titleCase(item.activity_type)}</span>
                      </div>
                      <div className="list-meta">
                        {item.subject_name} · {item.faculty_name}
                      </div>
                      {item.description && (
                        <p className="small muted" style={{ marginTop: 4 }}>{item.description}</p>
                      )}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </AsyncSection>
      </PlainCard>
    </>
  )
}
