import { useEffect, useState } from 'react'
import { Save, Settings as SettingsIcon, ShieldCheck } from 'lucide-react'
import { adminApi } from '../../services/endpoints'
import { useApi } from '../../hooks/useApi'
import { readError } from '../../services/api'
import { Card, PageHeader, PlainCard } from '../../components/UI'
import { AsyncSection, Loading } from '../../components/States'
import { useToast } from '../../context/ToastContext'
import { formatDateTime, titleCase } from '../../utils/format'

const BOOLEAN_KEYS = ['attendance_excused_ignored', 'attendance_late_counts_present']

export default function AdminSettings() {
  const toast = useToast()
  const settings = useApi(() => adminApi.settings(), [])
  const audit = useApi(() => adminApi.auditLogs({ limit: 25 }), [])

  const [values, setValues] = useState({})
  const [savingKey, setSavingKey] = useState(null)

  useEffect(() => {
    if (settings.data) {
      setValues(Object.fromEntries(settings.data.map((item) => [item.setting_key, item.setting_value])))
    }
  }, [settings.data])

  const save = async (key) => {
    setSavingKey(key)
    try {
      await adminApi.updateSetting(key, String(values[key]))
      toast.success('Setting updated', 'The new value applies immediately across the application.')
      settings.refetch()
      audit.refetch()
    } catch (err) {
      toast.error('Could not update setting', readError(err))
    } finally {
      setSavingKey(null)
    }
  }

  return (
    <>
      <PageHeader
        title="System Settings"
        subtitle="Attendance thresholds and institution configuration"
      />

      <div className="alert info">
        <ShieldCheck size={16} />
        <span>
          These values are the single source of truth for attendance status. Changing a threshold
          updates every dashboard, report and student view immediately.
        </span>
      </div>

      <div className="grid sidebar-split">
        <Card title="Configuration" subtitle="Edit a value and save it">
          {settings.loading ? (
            <Loading rows={5} />
          ) : settings.error ? (
            <p className="small" style={{ color: 'var(--crit)' }}>{settings.error}</p>
          ) : (
            <div className="stack">
              {(settings.data ?? []).map((setting) => {
                const isBoolean = BOOLEAN_KEYS.includes(setting.setting_key)
                const isThreshold = setting.setting_key.endsWith('_threshold')
                return (
                  <div key={setting.id} className="field" style={{ marginBottom: 0 }}>
                    <label htmlFor={setting.setting_key}>
                      {titleCase(setting.setting_key)}
                    </label>
                    <div className="flex-center" style={{ gap: 8 }}>
                      {isBoolean ? (
                        <select
                          id={setting.setting_key}
                          className="select"
                          value={values[setting.setting_key] ?? 'true'}
                          onChange={(event) =>
                            setValues({ ...values, [setting.setting_key]: event.target.value })
                          }
                        >
                          <option value="true">Yes</option>
                          <option value="false">No</option>
                        </select>
                      ) : (
                        <input
                          id={setting.setting_key}
                          className="input"
                          type={isThreshold ? 'number' : 'text'}
                          min={isThreshold ? 0 : undefined}
                          max={isThreshold ? 100 : undefined}
                          value={values[setting.setting_key] ?? ''}
                          onChange={(event) =>
                            setValues({ ...values, [setting.setting_key]: event.target.value })
                          }
                        />
                      )}
                      <button
                        type="button"
                        className="btn"
                        onClick={() => save(setting.setting_key)}
                        disabled={
                          savingKey === setting.setting_key ||
                          values[setting.setting_key] === setting.setting_value
                        }
                      >
                        {savingKey === setting.setting_key ? <span className="spinner" /> : <Save size={14} />}
                        Save
                      </button>
                    </div>
                    {setting.description && <div className="field-hint">{setting.description}</div>}
                  </div>
                )
              })}
            </div>
          )}
        </Card>

        <Card title="About this deployment">
          <div className="stack" style={{ gap: 10 }}>
            <InfoLine label="Application" value="Smart Curriculum Activity & Attendance" />
            <InfoLine label="Version" value="1.0.0" />
            <InfoLine label="Backend" value="FastAPI + SQLAlchemy" />
            <InfoLine label="Database" value="MySQL" />
            <InfoLine label="Frontend" value="React + Vite" />
            <InfoLine label="API documentation" value="/docs" />
          </div>
          <div className="alert warning mt-lg" style={{ marginBottom: 0 }}>
            <SettingsIcon size={16} />
            <span>
              Demo accounts use a shared development password. Change every password before using
              this system with real student data.
            </span>
          </div>
        </Card>
      </div>

      <div className="mt-lg">
        <PlainCard title="Audit log" subtitle="Who changed what, and when">
          <AsyncSection
            loading={audit.loading}
            error={audit.error}
            onRetry={audit.refetch}
            isEmpty={(audit.data?.length ?? 0) === 0}
            emptyTitle="No audit entries"
            emptyMessage="Sensitive actions are recorded here automatically."
          >
            <div className="table-wrap">
              <table className="data responsive">
                <thead>
                  <tr>
                    <th>When</th>
                    <th>User</th>
                    <th>Action</th>
                    <th>Entity</th>
                    <th>Details</th>
                    <th>IP</th>
                  </tr>
                </thead>
                <tbody>
                  {(audit.data ?? []).map((log) => (
                    <tr key={log.id}>
                      <td data-label="When" className="nowrap xsmall">{formatDateTime(log.created_at)}</td>
                      <td data-label="User">{log.user_name ?? 'System'}</td>
                      <td data-label="Action"><span className="badge">{log.action.replace(/_/g, ' ')}</span></td>
                      <td data-label="Entity" className="xsmall muted">
                        {log.entity_type}{log.entity_id ? ` #${log.entity_id}` : ''}
                      </td>
                      <td data-label="Details" className="small">{log.description}</td>
                      <td data-label="IP" className="xsmall muted">{log.ip_address ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </AsyncSection>
        </PlainCard>
      </div>
    </>
  )
}

function InfoLine({ label, value }) {
  return (
    <div className="flex-between small" style={{ borderBottom: '1px solid var(--ink-100)', paddingBottom: 7 }}>
      <span className="muted">{label}</span>
      <strong>{value}</strong>
    </div>
  )
}
