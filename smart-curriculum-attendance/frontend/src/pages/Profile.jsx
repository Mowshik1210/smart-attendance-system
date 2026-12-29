import { useState } from 'react'
import { KeyRound, Mail, Phone, ShieldCheck } from 'lucide-react'
import { authApi } from '../services/endpoints'
import { readError } from '../services/api'
import { Card, Field, PageHeader } from '../components/UI'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { initials, titleCase } from '../utils/format'

export default function Profile() {
  const { user, student, faculty, role } = useAuth()
  const toast = useToast()

  const [form, setForm] = useState({ current_password: '', new_password: '', confirm: '' })
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)

  const details =
    role === 'student'
      ? [
          ['Roll number', student?.roll_number],
          ['Register number', student?.register_number],
          ['Class', student?.class_name],
          ['Department', student?.department_name],
          ['Admission year', student?.admission_year],
        ]
      : role === 'faculty'
        ? [
            ['Employee ID', faculty?.employee_id],
            ['Designation', faculty?.designation],
            ['Department', faculty?.department_name],
          ]
        : [['Access level', 'Institution administrator']]

  const validate = () => {
    const next = {}
    if (!form.current_password) next.current_password = 'Enter your current password.'
    if (!form.new_password) next.new_password = 'Enter a new password.'
    else if (form.new_password.length < 8) next.new_password = 'Use at least 8 characters.'
    if (form.new_password !== form.confirm) next.confirm = 'Passwords do not match.'
    setErrors(next)
    return Object.keys(next).length === 0
  }

  const submit = async (event) => {
    event.preventDefault()
    if (!validate()) return
    setSaving(true)
    try {
      await authApi.changePassword({
        current_password: form.current_password,
        new_password: form.new_password,
      })
      toast.success('Password updated', 'Use your new password the next time you sign in.')
      setForm({ current_password: '', new_password: '', confirm: '' })
      setErrors({})
    } catch (err) {
      toast.error('Could not update password', readError(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <PageHeader title="Profile" subtitle="Your account details and security settings" />

      <div className="grid sidebar-split">
        <Card title="Account information">
          <div className="flex-center" style={{ gap: 14, marginBottom: 18 }}>
            <div className="avatar lg">{initials(user?.full_name)}</div>
            <div>
              <h2>{user?.full_name}</h2>
              <div className="small muted">{titleCase(role)} account</div>
              <span className="badge safe" style={{ marginTop: 6 }}>
                <ShieldCheck size={12} /> {user?.is_active ? 'Active' : 'Inactive'}
              </span>
            </div>
          </div>

          <div className="grid cols-2" style={{ gap: 10 }}>
            <InfoRow icon={Mail} label="Email" value={user?.email} />
            <InfoRow icon={Phone} label="Phone" value={user?.phone || 'Not provided'} />
            <InfoRow label="Username" value={user?.username} />
            {details.map(([label, value]) => (
              <InfoRow key={label} label={label} value={value || '—'} />
            ))}
          </div>
        </Card>

        <Card title="Change password" subtitle="Choose a strong password you do not use elsewhere">
          <form onSubmit={submit} noValidate>
            <Field label="Current password" required error={errors.current_password} htmlFor="current_password">
              <input
                id="current_password"
                type="password"
                className={`input ${errors.current_password ? 'invalid' : ''}`}
                value={form.current_password}
                autoComplete="current-password"
                onChange={(event) => setForm({ ...form, current_password: event.target.value })}
              />
            </Field>
            <Field
              label="New password"
              required
              error={errors.new_password}
              hint="Minimum 8 characters."
              htmlFor="new_password"
            >
              <input
                id="new_password"
                type="password"
                className={`input ${errors.new_password ? 'invalid' : ''}`}
                value={form.new_password}
                autoComplete="new-password"
                onChange={(event) => setForm({ ...form, new_password: event.target.value })}
              />
            </Field>
            <Field label="Confirm new password" required error={errors.confirm} htmlFor="confirm_password">
              <input
                id="confirm_password"
                type="password"
                className={`input ${errors.confirm ? 'invalid' : ''}`}
                value={form.confirm}
                autoComplete="new-password"
                onChange={(event) => setForm({ ...form, confirm: event.target.value })}
              />
            </Field>
            <button type="submit" className="btn block" disabled={saving}>
              {saving ? <span className="spinner" /> : <KeyRound size={15} />} Update password
            </button>
          </form>
        </Card>
      </div>
    </>
  )
}

function InfoRow({ icon: Icon, label, value }) {
  return (
    <div style={{ background: 'var(--ink-50)', borderRadius: 8, padding: '9px 11px' }}>
      <div className="xsmall muted flex-center" style={{ gap: 5 }}>
        {Icon && <Icon size={12} />} {label}
      </div>
      <div className="small bold truncate" title={String(value ?? '')}>{value}</div>
    </div>
  )
}
