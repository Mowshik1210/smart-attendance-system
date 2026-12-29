import { useState } from 'react'
import { Megaphone } from 'lucide-react'
import { studentApi } from '../../services/endpoints'
import { useApi, useDebounced } from '../../hooks/useApi'
import { PageHeader, PlainCard, SearchInput, Select } from '../../components/UI'
import { AsyncSection } from '../../components/States'
import { PRIORITIES, formatDateTime, titleCase } from '../../utils/format'

export default function StudentUpdates() {
  const [search, setSearch] = useState('')
  const [priority, setPriority] = useState('')
  const debouncedSearch = useDebounced(search)

  const { data, loading, error, refetch } = useApi(
    () =>
      studentApi.updates({
        search: debouncedSearch || undefined,
        priority: priority || undefined,
      }),
    [debouncedSearch, priority],
  )

  return (
    <>
      <PageHeader
        title="Academic Updates"
        subtitle="Announcements from your faculty and the administration"
      />

      <div className="filters">
        <SearchInput value={search} onChange={setSearch} label="Search updates" placeholder="Search by title" />
        <Select
          label="Priority"
          value={priority}
          onChange={setPriority}
          placeholder="All priorities"
          options={PRIORITIES.map((value) => ({ value, label: titleCase(value) }))}
        />
      </div>

      <PlainCard title={`${data?.length ?? 0} update${(data?.length ?? 0) === 1 ? '' : 's'}`}>
        <AsyncSection
          loading={loading}
          error={error}
          onRetry={refetch}
          isEmpty={(data?.length ?? 0) === 0}
          emptyTitle="No academic updates."
          emptyMessage="Announcements published for your class or department appear here."
          emptyIcon={Megaphone}
        >
          <div className="card-body">
            {(data ?? []).map((item) => (
              <article className={`update-item ${item.priority}`} key={item.id}>
                <div className="flex-between flex-wrap">
                  <strong>{item.title}</strong>
                  <span className={`badge ${item.priority}`}>{titleCase(item.priority)}</span>
                </div>
                <p className="small" style={{ marginTop: 6 }}>{item.content}</p>
                <div className="xsmall muted" style={{ marginTop: 7 }}>
                  {item.author_name} · {item.target_label} · {formatDateTime(item.published_at)}
                </div>
              </article>
            ))}
          </div>
        </AsyncSection>
      </PlainCard>
    </>
  )
}
