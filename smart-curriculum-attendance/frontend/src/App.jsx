import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './context/AuthContext'
import DashboardLayout from './layouts/DashboardLayout'
import Login from './pages/Login'
import NotFound from './pages/NotFound'

import StudentDashboard from './pages/student/Dashboard'
import StudentAttendance from './pages/student/Attendance'
import StudentAttendanceDetail from './pages/student/AttendanceDetail'
import StudentAssignments from './pages/student/Assignments'
import StudentActivities from './pages/student/Activities'
import StudentUpdates from './pages/student/Updates'
import Notifications from './pages/Notifications'
import Profile from './pages/Profile'

import FacultyDashboard from './pages/faculty/Dashboard'
import FacultyClasses from './pages/faculty/Classes'
import MarkAttendance from './pages/faculty/MarkAttendance'
import AttendanceHistory from './pages/faculty/AttendanceHistory'
import FacultyAssignments from './pages/faculty/Assignments'
import FacultyActivities from './pages/faculty/Activities'
import FacultyUpdates from './pages/faculty/Updates'
import FacultyReports from './pages/faculty/Reports'

import AdminDashboard from './pages/admin/Dashboard'
import AdminStudents from './pages/admin/Students'
import AdminFaculty from './pages/admin/Faculty'
import AdminDepartments from './pages/admin/Departments'
import AdminClasses from './pages/admin/Classes'
import AdminSubjects from './pages/admin/Subjects'
import AdminFacultyAssignments from './pages/admin/FacultyAssignments'
import AdminReports from './pages/admin/Reports'
import AdminAcademicYears from './pages/admin/AcademicYears'
import AdminSettings from './pages/admin/Settings'

/** Blocks unauthenticated users and users whose role is not allowed. */
function ProtectedRoute({ allow, children }) {
  const { isAuthenticated, role, loading } = useAuth()

  if (loading) {
    return (
      <div className="flex-center" style={{ minHeight: '100vh', justifyContent: 'center' }}>
        <span className="spinner dark" />
        <span className="muted">Loading your workspace…</span>
      </div>
    )
  }
  if (!isAuthenticated) return <Navigate to="/login" replace />
  if (allow && !allow.includes(role)) return <Navigate to={`/${role}`} replace />
  return children
}

function HomeRedirect() {
  const { isAuthenticated, role, loading } = useAuth()
  if (loading) return null
  return <Navigate to={isAuthenticated ? `/${role}` : '/login'} replace />
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/" element={<HomeRedirect />} />

      <Route
        path="/student"
        element={
          <ProtectedRoute allow={['student']}>
            <DashboardLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<StudentDashboard />} />
        <Route path="attendance" element={<StudentAttendance />} />
        <Route path="attendance/:subjectId" element={<StudentAttendanceDetail />} />
        <Route path="assignments" element={<StudentAssignments />} />
        <Route path="activities" element={<StudentActivities />} />
        <Route path="updates" element={<StudentUpdates />} />
        <Route path="notifications" element={<Notifications />} />
        <Route path="profile" element={<Profile />} />
      </Route>

      <Route
        path="/faculty"
        element={
          <ProtectedRoute allow={['faculty']}>
            <DashboardLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<FacultyDashboard />} />
        <Route path="classes" element={<FacultyClasses />} />
        <Route path="attendance" element={<MarkAttendance />} />
        <Route path="history" element={<AttendanceHistory />} />
        <Route path="assignments" element={<FacultyAssignments />} />
        <Route path="activities" element={<FacultyActivities />} />
        <Route path="updates" element={<FacultyUpdates />} />
        <Route path="reports" element={<FacultyReports />} />
        <Route path="notifications" element={<Notifications />} />
        <Route path="profile" element={<Profile />} />
      </Route>

      <Route
        path="/admin"
        element={
          <ProtectedRoute allow={['admin']}>
            <DashboardLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<AdminDashboard />} />
        <Route path="students" element={<AdminStudents />} />
        <Route path="faculty" element={<AdminFaculty />} />
        <Route path="departments" element={<AdminDepartments />} />
        <Route path="classes" element={<AdminClasses />} />
        <Route path="subjects" element={<AdminSubjects />} />
        <Route path="assignments" element={<AdminFacultyAssignments />} />
        <Route path="reports" element={<AdminReports />} />
        <Route path="updates" element={<FacultyUpdates />} />
        <Route path="years" element={<AdminAcademicYears />} />
        <Route path="notifications" element={<Notifications />} />
        <Route path="settings" element={<AdminSettings />} />
        <Route path="profile" element={<Profile />} />
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}
