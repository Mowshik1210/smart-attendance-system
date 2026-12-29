import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  Bell, BookOpen, Building2, CalendarDays, CalendarRange, ClipboardCheck, ClipboardList,
  FileBarChart, GraduationCap, History, LayoutDashboard, LogOut, Megaphone, Menu,
  Settings, UserCog, UserRound, Users, X,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import NotificationBell from '../components/NotificationBell'
import { initials } from '../utils/format'

const NAV = {
  student: [
    { to: '/student', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/student/attendance', label: 'My Attendance', icon: ClipboardCheck },
    { to: '/student/assignments', label: 'Assignments', icon: ClipboardList },
    { to: '/student/activities', label: 'Activities', icon: CalendarDays },
    { to: '/student/updates', label: 'Academic Updates', icon: Megaphone },
    { to: '/student/notifications', label: 'Notifications', icon: Bell },
    { to: '/student/profile', label: 'Profile', icon: UserRound },
  ],
  faculty: [
    { to: '/faculty', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/faculty/classes', label: 'My Classes', icon: Users },
    { to: '/faculty/attendance', label: 'Mark Attendance', icon: ClipboardCheck },
    { to: '/faculty/history', label: 'Attendance History', icon: History },
    { to: '/faculty/assignments', label: 'Assignments', icon: ClipboardList },
    { to: '/faculty/activities', label: 'Activities', icon: CalendarDays },
    { to: '/faculty/updates', label: 'Academic Updates', icon: Megaphone },
    { to: '/faculty/reports', label: 'Reports', icon: FileBarChart },
    { to: '/faculty/notifications', label: 'Notifications', icon: Bell },
    { to: '/faculty/profile', label: 'Profile', icon: UserRound },
  ],
  admin: [
    { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/admin/students', label: 'Students', icon: GraduationCap },
    { to: '/admin/faculty', label: 'Faculty', icon: UserCog },
    { to: '/admin/departments', label: 'Departments', icon: Building2 },
    { to: '/admin/classes', label: 'Classes', icon: Users },
    { to: '/admin/subjects', label: 'Subjects', icon: BookOpen },
    { to: '/admin/assignments', label: 'Faculty Assignments', icon: ClipboardList },
    { to: '/admin/reports', label: 'Attendance Reports', icon: FileBarChart },
    { to: '/admin/updates', label: 'Academic Updates', icon: Megaphone },
    { to: '/admin/years', label: 'Academic Years', icon: CalendarRange },
    { to: '/admin/notifications', label: 'Notifications', icon: Bell },
    { to: '/admin/settings', label: 'Settings', icon: Settings },
  ],
}

const ROLE_TITLE = {
  student: 'Student Portal',
  faculty: 'Faculty Portal',
  admin: 'Administration',
}

export default function DashboardLayout() {
  const { user, student, faculty, role, logout } = useAuth()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const navigate = useNavigate()
  const location = useLocation()

  // Close the mobile drawer whenever the route changes.
  useEffect(() => setSidebarOpen(false), [location.pathname])

  const items = NAV[role] ?? []
  const basePath = `/${role}`
  const activeItem = [...items]
    .sort((a, b) => b.to.length - a.to.length)
    .find((item) => location.pathname === item.to || location.pathname.startsWith(`${item.to}/`))

  const contextLine =
    role === 'student'
      ? [student?.roll_number, student?.class_name].filter(Boolean).join(' • ')
      : role === 'faculty'
        ? [faculty?.employee_id, faculty?.department_name].filter(Boolean).join(' • ')
        : 'Institution administration'

  const handleLogout = async () => {
    await logout()
    navigate('/login', { replace: true })
  }

  return (
    <div className="app-shell">
      {sidebarOpen && (
        <div
          className="sidebar-scrim"
          onClick={() => setSidebarOpen(false)}
          role="presentation"
        />
      )}

      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`} aria-label="Main navigation">
        <div className="sidebar-brand">
          <div className="sidebar-logo" aria-hidden="true">SC</div>
          <div className="sidebar-brand-text">
            <strong>Smart Curriculum</strong>
            <span>{ROLE_TITLE[role] ?? 'Portal'}</span>
          </div>
          <button
            type="button"
            className="btn ghost icon sidebar-close"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="sidebar-nav">
          <div className="sidebar-section">Menu</div>
          {items.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
            >
              <item.icon size={17} />
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-user">
            <div className="avatar">{initials(user?.full_name)}</div>
            <div style={{ minWidth: 0 }}>
              <div className="sidebar-user-name truncate">{user?.full_name}</div>
              <div className="sidebar-user-role">{role}</div>
            </div>
          </div>
          <button type="button" className="nav-item" style={{ width: '100%' }} onClick={handleLogout}>
            <LogOut size={17} /> Logout
          </button>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <button
            type="button"
            className="hamburger"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open navigation"
          >
            <Menu size={20} />
          </button>
          <div style={{ minWidth: 0 }}>
            <div className="topbar-title">{activeItem?.label ?? 'Dashboard'}</div>
            <div className="topbar-subtitle truncate">{contextLine}</div>
          </div>
          <div className="topbar-spacer" />
          <NotificationBell basePath={basePath} />
          <div className="avatar" title={user?.full_name}>{initials(user?.full_name)}</div>
        </header>

        <main className="page">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
