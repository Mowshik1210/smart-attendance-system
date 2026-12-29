import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import {
  AlertCircle, BarChart3, BellRing, CalendarCheck, Eye, EyeOff, GraduationCap, LogIn,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'

const DEMO_ACCOUNTS = [
  { role: 'Student', email: 'student@smartcampus.local' },
  { role: 'Faculty', email: 'faculty@smartcampus.local' },
  { role: 'Admin', email: 'admin@smartcampus.local' },
]
const DEMO_PASSWORD = 'Demo@123'

const FEATURES = [
  { icon: CalendarCheck, title: 'Attendance in seconds', text: 'Mark a full class and save with one tap.' },
  { icon: BarChart3, title: 'Live attendance insight', text: 'Subject-wise percentages with safe, warning and critical status.' },
  { icon: BellRing, title: 'Nothing missed', text: 'Assignments, activities and updates reach students instantly.' },
]

export default function Login() {
  const { login, isAuthenticated, role, loading, sessionExpired, dismissSessionExpired } = useAuth()
  const navigate = useNavigate()

  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState(null)
  const [fieldErrors, setFieldErrors] = useState({})
  const [submitting, setSubmitting] = useState(false)

  if (loading) {
    return (
      <div className="login-page">
        <div className="login-panel" style={{ gridColumn: '1 / -1' }}>
          <div className="flex-center">
            <span className="spinner dark" /> <span className="muted">Restoring your session…</span>
          </div>
        </div>
      </div>
    )
  }

  if (isAuthenticated) return <Navigate to={`/${role}`} replace />

  const validate = () => {
    const errors = {}
    if (!identifier.trim()) errors.identifier = 'Enter your email or username.'
    if (!password) errors.password = 'Enter your password.'
    else if (password.length < 4) errors.password = 'Password is too short.'
    setFieldErrors(errors)
    return Object.keys(errors).length === 0
  }

  const submit = async (event) => {
    event.preventDefault()
    setError(null)
    dismissSessionExpired()
    if (!validate()) return

    setSubmitting(true)
    const result = await login(identifier.trim(), password)
    setSubmitting(false)

    if (result.ok) navigate(`/${result.role}`, { replace: true })
    else setError(result.message)
  }

  const applyDemoAccount = (email) => {
    setIdentifier(email)
    setPassword(DEMO_PASSWORD)
    setFieldErrors({})
    setError(null)
  }

  return (
    <div className="login-page">
      <section className="login-hero">
        <div className="flex-center" style={{ marginBottom: 22 }}>
          <div
            className="sidebar-logo"
            style={{ width: 44, height: 44, fontSize: '1rem' }}
            aria-hidden="true"
          >
            SC
          </div>
          <strong style={{ fontSize: '1.02rem' }}>Smart Curriculum</strong>
        </div>
        <h1>Smart Curriculum Activity &amp; Attendance</h1>
        <p className="subtitle">
          One platform for attendance, curriculum activities and academic updates.
        </p>
        <div className="login-features">
          {FEATURES.map((feature) => (
            <div className="login-feature" key={feature.title}>
              <div className="login-feature-icon">
                <feature.icon size={16} />
              </div>
              <div>
                <strong>{feature.title}</strong>
                <div style={{ color: '#b9cdf2', fontSize: '0.82rem' }}>{feature.text}</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="login-panel">
        <div className="login-card">
          <div className="card">
            <div className="card-body">
              <div className="flex-center" style={{ marginBottom: 4 }}>
                <GraduationCap size={20} color="var(--brand-600)" />
                <h2>Sign in</h2>
              </div>
              <p className="small muted" style={{ marginBottom: 18 }}>
                Use your institution account. Your role is applied automatically.
              </p>

              {sessionExpired && (
                <div className="alert warning">
                  <AlertCircle size={16} />
                  <span>Your session expired. Please sign in again.</span>
                </div>
              )}

              {error && (
                <div className="alert error" role="alert">
                  <AlertCircle size={16} />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={submit} noValidate>
                <div className="field">
                  <label htmlFor="identifier">Email or username</label>
                  <input
                    id="identifier"
                    className={`input ${fieldErrors.identifier ? 'invalid' : ''}`}
                    type="text"
                    value={identifier}
                    autoComplete="username"
                    autoFocus
                    placeholder="you@smartcampus.local"
                    onChange={(event) => setIdentifier(event.target.value)}
                    aria-invalid={Boolean(fieldErrors.identifier)}
                  />
                  {fieldErrors.identifier && <div className="field-error">{fieldErrors.identifier}</div>}
                </div>

                <div className="field">
                  <label htmlFor="password">Password</label>
                  <div style={{ position: 'relative' }}>
                    <input
                      id="password"
                      className={`input ${fieldErrors.password ? 'invalid' : ''}`}
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      autoComplete="current-password"
                      placeholder="Enter your password"
                      onChange={(event) => setPassword(event.target.value)}
                      style={{ paddingRight: 42 }}
                      aria-invalid={Boolean(fieldErrors.password)}
                    />
                    <button
                      type="button"
                      className="btn ghost icon"
                      style={{ position: 'absolute', right: 4, top: 3 }}
                      onClick={() => setShowPassword((visible) => !visible)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                  {fieldErrors.password && <div className="field-error">{fieldErrors.password}</div>}
                </div>

                <button type="submit" className="btn block" disabled={submitting}>
                  {submitting ? <><span className="spinner" /> Signing in…</> : <><LogIn size={16} /> Sign in</>}
                </button>
              </form>

              <div className="demo-accounts">
                <h4>Demo accounts — development only</h4>
                {DEMO_ACCOUNTS.map((account) => (
                  <button
                    key={account.email}
                    type="button"
                    className="demo-account"
                    onClick={() => applyDemoAccount(account.email)}
                  >
                    <strong style={{ minWidth: 56 }}>{account.role}</strong>
                    <span className="truncate">{account.email}</span>
                  </button>
                ))}
                <div className="xsmall muted" style={{ marginTop: 7 }}>
                  Password for all demo accounts: <strong>{DEMO_PASSWORD}</strong>. Change these
                  credentials before any production use.
                </div>
              </div>
            </div>
          </div>
          <p className="xsmall muted center" style={{ marginTop: 14 }}>
            VIGYAN &apos;26 Project Expo · Team INNOVATORS · Department of EEE
          </p>
        </div>
      </section>
    </div>
  )
}
