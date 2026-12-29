/*
 * PRESENTATION / UI DEMO MODE
 * ----------------------------
 * This file replaces the live REST calls with local demo data so the frontend
 * can be presented without running FastAPI or MySQL.
 *
 * To return to the real application, restore the original endpoints.js file.
 */

const today = new Date()
const iso = (d) => {
  const x = new Date(d)
  return x.toISOString().slice(0, 10)
}
const daysFromToday = (n) => {
  const d = new Date(today)
  d.setDate(d.getDate() + n)
  return iso(d)
}
const ago = (n) => daysFromToday(-n)
const ok = (data) => Promise.resolve({ data })

const rules = { safe: 75, warning: 65, late_counts_present: true, excused_ignored: true }

const departments = [
  { id: 1, code: 'EEE', name: 'Electrical and Electronics Engineering', description: 'Electrical and electronics engineering department' },
  { id: 2, code: 'CSE', name: 'Computer Science and Engineering', description: 'Computer science department' },
]
const years = [
  { id: 1, name: '2026-2027', start_date: '2026-06-01', end_date: '2027-05-31', is_current: true },
  { id: 2, name: '2025-2026', start_date: '2025-06-01', end_date: '2026-05-31', is_current: false },
]
const classes = [
  { id: 1, department_id: 1, academic_year_id: 1, year: 'II', section: 'A', semester: 3, class_name: 'EEE II A', department_name: departments[0].name, student_count: 30 },
  { id: 2, department_id: 1, academic_year_id: 1, year: 'II', section: 'B', semester: 3, class_name: 'EEE II B', department_name: departments[0].name, student_count: 28 },
  { id: 3, department_id: 2, academic_year_id: 1, year: 'II', section: 'A', semester: 3, class_name: 'CSE II A', department_name: departments[1].name, student_count: 32 },
]
const subjects = [
  { id: 1, subject_code: 'EE2301', subject_name: 'Digital Electronics', credits: 4, semester: 3, department_id: 1, is_active: true, department_name: departments[0].name },
  { id: 2, subject_code: 'EE2302', subject_name: 'Electrical Machines', credits: 4, semester: 3, department_id: 1, is_active: true, department_name: departments[0].name },
  { id: 3, subject_code: 'EE2303', subject_name: 'Signals and Systems', credits: 3, semester: 3, department_id: 1, is_active: true, department_name: departments[0].name },
  { id: 4, subject_code: 'EE2304', subject_name: 'Embedded Systems', credits: 3, semester: 3, department_id: 1, is_active: true, department_name: departments[0].name },
  { id: 5, subject_code: 'MA2301', subject_name: 'Engineering Mathematics', credits: 4, semester: 3, department_id: 1, is_active: true, department_name: departments[0].name },
  { id: 6, subject_code: 'CS2301', subject_name: 'Data Structures', credits: 4, semester: 3, department_id: 2, is_active: true, department_name: departments[1].name },
]

const students = Array.from({ length: 12 }, (_, i) => ({
  id: i + 1,
  user_id: i + 10,
  roll_number: `717825E1${String(11 + i).padStart(2, '0')}`,
  register_number: `REG2026${String(100 + i)}`,
  class_id: 1,
  department_id: 1,
  admission_year: 2025,
  full_name: ['Bhuvaneswari L', 'Hariharan C', 'Pradeepa S', 'Rakesh R', 'Sanjay S', 'Arun Kumar', 'Divya R', 'Karthik M', 'Nithya S', 'Rahul P', 'Sneha V', 'Vignesh K'][i],
  email: `student${i + 1}@smartcampus.local`,
  phone: `98765012${String(i).padStart(2, '0')}`,
  is_active: true,
  class_name: 'EEE II A',
  department_name: departments[0].name,
}))

const facultyMembers = [
  { id: 1, user_id: 2, employee_id: 'EEE-F001', department_id: 1, designation: 'Assistant Professor', full_name: 'Dr. Manonmani N', email: 'faculty@smartcampus.local', phone: '9876543210', is_active: true, department_name: departments[0].name },
  { id: 2, user_id: 3, employee_id: 'EEE-F002', department_id: 1, designation: 'Professor', full_name: 'Dr. Aravind Kumar', email: 'aravind@smartcampus.local', phone: '9876543211', is_active: true, department_name: departments[0].name },
  { id: 3, user_id: 4, employee_id: 'CSE-F001', department_id: 2, designation: 'Assistant Professor', full_name: 'Dr. Priya S', email: 'priya@smartcampus.local', phone: '9876543212', is_active: true, department_name: departments[1].name },
]

const assignments = [
  { id: 1, subject_id: 1, class_id: 1, faculty_id: 1, title: 'Combinational Logic Design', description: 'Design and verify a 4-bit arithmetic logic unit.', due_date: daysFromToday(3), attachment_url: null, created_at: new Date().toISOString(), subject_name: 'Digital Electronics', subject_code: 'EE2301', class_name: 'EEE II A', faculty_name: 'Dr. Manonmani N', status: 'upcoming', days_remaining: 3 },
  { id: 2, subject_id: 4, class_id: 1, faculty_id: 1, title: '8051 Mini Project', description: 'Build a sensor-based embedded systems prototype.', due_date: daysFromToday(1), attachment_url: null, created_at: new Date().toISOString(), subject_name: 'Embedded Systems', subject_code: 'EE2304', class_name: 'EEE II A', faculty_name: 'Dr. Manonmani N', status: 'due_soon', days_remaining: 1 },
  { id: 3, subject_id: 2, class_id: 1, faculty_id: 2, title: 'Transformer Performance Analysis', description: 'Prepare a short analysis of transformer efficiency.', due_date: ago(3), attachment_url: null, created_at: new Date().toISOString(), subject_name: 'Electrical Machines', subject_code: 'EE2302', class_name: 'EEE II A', faculty_name: 'Dr. Aravind Kumar', status: 'overdue', days_remaining: -3 },
]

const activities = [
  { id: 1, subject_id: 1, class_id: 1, faculty_id: 1, title: 'Digital Logic Laboratory', description: 'Hands-on implementation of multiplexers and decoders.', activity_type: 'laboratory', activity_date: ago(1), created_at: new Date().toISOString(), subject_name: 'Digital Electronics', subject_code: 'EE2301', class_name: 'EEE II A', faculty_name: 'Dr. Manonmani N' },
  { id: 2, subject_id: 4, class_id: 1, faculty_id: 1, title: 'Embedded Systems Workshop', description: 'Microcontroller programming and sensor integration workshop.', activity_type: 'workshop', activity_date: ago(3), created_at: new Date().toISOString(), subject_name: 'Embedded Systems', subject_code: 'EE2304', class_name: 'EEE II A', faculty_name: 'Dr. Manonmani N' },
  { id: 3, subject_id: 3, class_id: 1, faculty_id: 2, title: 'Signals Simulation Session', description: 'MATLAB-based signal analysis activity.', activity_type: 'project', activity_date: ago(5), created_at: new Date().toISOString(), subject_name: 'Signals and Systems', subject_code: 'EE2303', class_name: 'EEE II A', faculty_name: 'Dr. Aravind Kumar' },
]

const updates = [
  { id: 1, title: 'Internal Assessment - I', content: 'Internal Assessment I will begin next Monday. Students are requested to review the syllabus and timetable.', created_by: 1, target_class_id: 1, target_department_id: null, published_at: new Date().toISOString(), expires_at: daysFromToday(10), priority: 'high', author_name: 'Dr. Manonmani N', target_label: 'EEE II A' },
  { id: 2, title: 'Department Seminar', content: 'A technical seminar on Smart Grids will be conducted in Seminar Hall 2 at 2:00 PM.', created_by: 1, target_class_id: 1, target_department_id: null, published_at: new Date(Date.now() - 86400000).toISOString(), expires_at: daysFromToday(5), priority: 'normal', author_name: 'Dr. Manonmani N', target_label: 'EEE II A' },
  { id: 3, title: 'Lab Record Submission', content: 'Submit the completed Digital Electronics laboratory record before Friday.', created_by: 2, target_class_id: null, target_department_id: 1, published_at: new Date(Date.now() - 2 * 86400000).toISOString(), expires_at: daysFromToday(4), priority: 'urgent', author_name: 'Dr. Aravind Kumar', target_label: 'Electrical and Electronics Engineering' },
]

const notifications = [
  { id: 1, user_id: 10, title: 'Attendance Update', message: 'Your attendance for Digital Electronics has been updated.', notification_type: 'attendance', is_read: false, created_at: new Date().toISOString() },
  { id: 2, user_id: 10, title: 'New Assignment', message: 'Combinational Logic Design is due in 3 days.', notification_type: 'assignment', is_read: false, created_at: new Date(Date.now() - 3600000).toISOString() },
  { id: 3, user_id: 10, title: 'Academic Update', message: 'Internal Assessment - I has been announced.', notification_type: 'update', is_read: true, created_at: new Date(Date.now() - 86400000).toISOString() },
]

const attendanceSubjects = subjects.slice(0, 5).map((s, i) => {
  const total = 24 - i
  const present = [22, 20, 18, 21, 19][i]
  const late = i === 2 ? 1 : 0
  const absent = total - present - late
  const percentage = Math.round(((present + late) / total) * 10000) / 100
  return { subject_id: s.id, subject_code: s.subject_code, subject_name: s.subject_name, total, present, absent, late, excused: 0, percentage, status: percentage >= 75 ? 'safe' : percentage >= 65 ? 'warning' : 'critical' }
})
const overall = { total: 118, present: 101, absent: 16, late: 1, excused: 0, percentage: 86.44, status: 'safe', weekly_percentage: 90.0, thresholds: rules }

const attendanceHistory = []
for (let i = 0; i < 14; i++) {
  const subject = subjects[i % 5]
  attendanceHistory.push({ session_id: 100 + i, session_date: ago(i + 1), start_time: '09:00:00', end_time: '09:50:00', subject_id: subject.id, subject_code: subject.subject_code, subject_name: subject.subject_name, topic: i % 2 ? 'Regular lecture' : 'Practical / discussion', status: i % 7 === 0 ? 'absent' : i % 5 === 0 ? 'late' : 'present', faculty_name: i % 2 ? 'Dr. Manonmani N' : 'Dr. Aravind Kumar' })
}

const sessions = Array.from({ length: 7 }, (_, i) => {
  const subject = subjects[i % 5]
  return { id: 100 + i, subject_id: subject.id, class_id: 1, faculty_id: 1, session_date: ago(i), start_time: '09:00:00', end_time: '09:50:00', topic: i === 0 ? 'Attendance & class activity' : 'Regular lecture', subject_name: subject.subject_name, subject_code: subject.subject_code, class_name: 'EEE II A', faculty_name: 'Dr. Manonmani N', present_count: 26 - (i % 4), absent_count: 3 + (i % 3), late_count: 1, excused_count: 0 }
})

const users = {
  student: { id: 10, username: 'student', email: 'student@smartcampus.local', role: 'student', full_name: 'Bhuvaneswari L', phone: '9876501200', profile_image: null, is_active: true },
  faculty: { id: 2, username: 'faculty', email: 'faculty@smartcampus.local', role: 'faculty', full_name: 'Dr. Manonmani N', phone: '9876543210', profile_image: null, is_active: true },
  admin: { id: 1, username: 'admin', email: 'admin@smartcampus.local', role: 'admin', full_name: 'System Administrator', phone: '9876543200', profile_image: null, is_active: true },
}

const profiles = {
  student: { user: users.student, student: students[0], faculty: null },
  faculty: { user: users.faculty, student: null, faculty: facultyMembers[0] },
  admin: { user: users.admin, student: null, faculty: null },
}

let currentRole = localStorage.getItem('scaa_demo_role') || null
const currentUser = () => (currentRole ? profiles[currentRole] : null)
const response = (data) => ok(data)
const message = (detail = 'Demo action completed.') => ok({ detail })
const findStudent = (id) => students.find((s) => Number(s.id) === Number(id)) || students[0]
const findSubject = (id) => subjects.find((s) => Number(s.id) === Number(id)) || subjects[0]
const findClass = (id) => classes.find((c) => Number(c.id) === Number(id)) || classes[0]

const teaching = [
  { id: 1, faculty_id: 1, subject_id: 1, class_id: 1, subject_code: 'EE2301', subject_name: 'Digital Electronics', class_name: 'EEE II A' },
  { id: 2, faculty_id: 1, subject_id: 4, class_id: 1, subject_code: 'EE2304', subject_name: 'Embedded Systems', class_name: 'EEE II A' },
  { id: 3, faculty_id: 1, subject_id: 3, class_id: 2, subject_code: 'EE2303', subject_name: 'Signals and Systems', class_name: 'EEE II B' },
]

export const authApi = {
  login: async (identifier, password) => {
    const normalized = identifier.trim().toLowerCase()
    const role = normalized.includes('admin') ? 'admin' : normalized.includes('faculty') ? 'faculty' : normalized.includes('student') ? 'student' : null
    if (!role || password !== 'Demo@123') {
      throw { response: { status: 401, data: { detail: 'Use one of the demo accounts shown on this page with password Demo@123.' } } }
    }
    currentRole = role
    localStorage.setItem('scaa_demo_role', role)
    return response({ access_token: `demo-token-${role}`, token_type: 'bearer', expires_in_minutes: 480, user: users[role] })
  },
  me: async () => response(currentUser()),
  logout: async () => { currentRole = null; localStorage.removeItem('scaa_demo_role'); return message('Signed out of demo mode.') },
  changePassword: async () => message('Password changes are disabled in UI demo mode.'),
}

export const studentApi = {
  dashboard: async () => response({ profile: students[0], attendance: overall, subjects: attendanceSubjects, counts: { assignments: assignments.length, pending_assignments: 2, activities: activities.length, unread_notifications: 2, subjects: attendanceSubjects.length }, upcoming_assignments: assignments.filter((x) => x.status !== 'overdue'), recent_activities: activities, recent_updates: updates, recent_attendance: attendanceHistory.slice(0, 8) }),
  profile: async () => response(students[0]),
  attendance: async () => response({ ...overall, subjects: attendanceSubjects, thresholds: rules }),
  attendanceHistory: async ({ subject_id } = {}) => response(subject_id ? attendanceHistory.filter((x) => Number(x.subject_id) === Number(subject_id)) : attendanceHistory),
  assignments: async ({ status_filter, search } = {}) => response(assignments.filter((x) => (!status_filter || x.status === status_filter) && (!search || x.title.toLowerCase().includes(search.toLowerCase())))),
  activities: async ({ activity_type, search } = {}) => response(activities.filter((x) => (!activity_type || x.activity_type === activity_type) && (!search || x.title.toLowerCase().includes(search.toLowerCase())))),
  updates: async ({ priority, search } = {}) => response(updates.filter((x) => (!priority || x.priority === priority) && (!search || x.title.toLowerCase().includes(search.toLowerCase())))),
  notifications: async ({ unread_only } = {}) => response(notifications.filter((x) => !unread_only || !x.is_read)),
}

export const facultyApi = {
  dashboard: async () => response({ counts: { classes: 2, subjects: 3, students: 58, todays_sessions: 2, unread_notifications: 3, attendance_percentage: 84.6 }, todays_sessions: sessions.slice(0, 2), recent_sessions: sessions, upcoming_assignments: assignments.slice(0, 2), recent_activities: activities, attendance_trend: [0,1,2,3,4,5].map((i) => ({ label: `${i + 1} Aug`, sessions: 3 + (i % 2), percentage: 80 + i })), thresholds: rules }),
  classes: async () => response(classes.slice(0, 2)),
  subjects: async () => response(subjects.slice(0, 5)),
  teachingMap: async () => response(teaching),
  classStudents: async (classId) => response(students.filter((s) => Number(s.class_id) === Number(classId) || Number(classId) === 1)),
}

export const attendanceApi = {
  createSession: async (payload) => {
    const subject = findSubject(payload.subject_id); const schoolClass = findClass(payload.class_id)
    const session = { id: 999, subject_id: Number(payload.subject_id), class_id: Number(payload.class_id), faculty_id: 1, session_date: payload.session_date, start_time: payload.start_time, end_time: payload.end_time, topic: payload.topic || 'Class session', subject_name: subject.subject_name, subject_code: subject.subject_code, class_name: schoolClass.class_name, faculty_name: 'Dr. Manonmani N', present_count: 0, absent_count: 0, late_count: 0, excused_count: 0 }
    sessions.unshift(session)
    return response(session)
  },
  listSessions: async ({ class_id, subject_id } = {}) => response(sessions.filter((s) => (!class_id || Number(s.class_id) === Number(class_id)) && (!subject_id || Number(s.subject_id) === Number(subject_id)))),
  session: async (id) => {
    const session = sessions.find((s) => Number(s.id) === Number(id)) || sessions[0]
    const roster = students.map((s, i) => ({ student_id: s.id, roll_number: s.roll_number, full_name: s.full_name, status: i % 8 === 0 ? 'absent' : i % 5 === 0 ? 'late' : 'present', record_id: 1000 + i }))
    return response({ session: { ...session, detail: 'Attendance session ready for presentation' }, students: roster })
  },
  saveRecords: async ({ session_id, records = [] }) => message(`Attendance saved for ${records.length || students.length} students in demo mode.`),
  updateRecord: async () => message('Attendance updated in demo mode.'),
  student: async () => response({ ...overall, subjects: attendanceSubjects, thresholds: rules }),
  subject: async (id) => response(attendanceSubjects.find((s) => Number(s.subject_id) === Number(id)) || attendanceSubjects[0]),
}

export const assignmentApi = {
  list: async ({ search } = {}) => response(assignments.filter((x) => !search || x.title.toLowerCase().includes(search.toLowerCase()))),
  create: async (payload) => { const item = { id: Date.now(), ...payload, subject_name: findSubject(payload.subject_id).subject_name, subject_code: findSubject(payload.subject_id).subject_code, class_name: findClass(payload.class_id).class_name, faculty_name: 'Dr. Manonmani N', status: 'upcoming', days_remaining: 7, created_at: new Date().toISOString() }; assignments.unshift(item); return response(item) },
  update: async (id, payload) => { const item = assignments.find((x) => x.id === id); if (item) Object.assign(item, payload); return response(item || payload) },
  remove: async (id) => { const i = assignments.findIndex((x) => x.id === id); if (i >= 0) assignments.splice(i, 1); return message('Assignment removed in demo mode.') },
}

export const activityApi = {
  list: async ({ activity_type, search } = {}) => response(activities.filter((x) => (!activity_type || x.activity_type === activity_type) && (!search || x.title.toLowerCase().includes(search.toLowerCase())))),
  create: async (payload) => { const s = findSubject(payload.subject_id); const c = findClass(payload.class_id); const item = { id: Date.now(), ...payload, subject_name: s.subject_name, subject_code: s.subject_code, class_name: c.class_name, faculty_name: 'Dr. Manonmani N', created_at: new Date().toISOString() }; activities.unshift(item); return response(item) },
  update: async (id, payload) => { const item = activities.find((x) => x.id === id); if (item) Object.assign(item, payload); return response(item || payload) },
  remove: async (id) => { const i = activities.findIndex((x) => x.id === id); if (i >= 0) activities.splice(i, 1); return message('Activity removed in demo mode.') },
}

export const updateApi = {
  list: async ({ priority, search } = {}) => response(updates.filter((x) => (!priority || x.priority === priority) && (!search || x.title.toLowerCase().includes(search.toLowerCase())))),
  create: async (payload) => { const item = { id: Date.now(), ...payload, created_by: 1, published_at: new Date().toISOString(), author_name: 'Dr. Manonmani N', target_label: payload.target_class_id ? findClass(payload.target_class_id).class_name : 'All students' }; updates.unshift(item); return response(item) },
  remove: async (id) => { const i = updates.findIndex((x) => x.id === id); if (i >= 0) updates.splice(i, 1); return message('Academic update removed in demo mode.') },
}

export const notificationApi = {
  list: async ({ unread_only } = {}) => response(notifications.filter((x) => !unread_only || !x.is_read)),
  unreadCount: async () => response({ unread: notifications.filter((x) => !x.is_read).length }),
  markRead: async (id) => { const item = notifications.find((x) => x.id === id); if (item) item.is_read = true; return response(item || notifications[0]) },
  markAllRead: async () => { notifications.forEach((x) => { x.is_read = true }); return message('All notifications marked as read.') },
  send: async (payload) => { const item = { id: Date.now(), ...payload, is_read: false, created_at: new Date().toISOString() }; notifications.unshift(item); return response(item) },
  remove: async (id) => { const i = notifications.findIndex((x) => x.id === id); if (i >= 0) notifications.splice(i, 1); return message('Notification removed.') },
}

const reportRows = students.map((s, i) => ({ student_id: s.id, roll_number: s.roll_number, student_name: s.full_name, class_name: 'EEE II A', department: 'EEE', total: 30, present: 24 + (i % 5), absent: 5 - (i % 3), late: 1, excused: 0, percentage: 80 + (i % 7), status: 'safe' }))

export const reportApi = {
  attendance: async () => response({ class_id: 1, class_name: 'EEE II A', subject_id: 1, subject_name: 'Digital Electronics', from_date: ago(30), to_date: iso(today), total_sessions: 18, average_percentage: 84.6, rows: reportRows, thresholds: rules }),
  student: async () => response({ student: { id: 1, roll_number: students[0].roll_number, name: students[0].full_name, class_name: 'EEE II A' }, overall, subjects: attendanceSubjects, thresholds: rules }),
  institution: async () => response({ count: reportRows.length, average_percentage: 84.6, rows: reportRows, thresholds: rules }),
}

export const referenceApi = {
  departments: async () => response(departments),
  classes: async () => response(classes),
  subjects: async () => response(subjects),
  academicYears: async () => response(years),
  attendanceRules: async () => response(rules),
}

export const adminApi = {
  dashboard: async () => response({ counts: { students: 180, faculty: 12, departments: 2, subjects: 18, classes: 6, sessions: 486, assignments: 42, activities: 31, average_attendance: 84.6, below_threshold: 14 }, department_attendance: [{ department_id: 1, label: 'EEE', name: 'Electrical and Electronics Engineering', percentage: 84.6, records: 2400 }, { department_id: 2, label: 'CSE', name: 'Computer Science and Engineering', percentage: 87.2, records: 2600 }], class_attendance: classes.map((c, i) => ({ class_id: c.id, label: c.class_name, percentage: 81 + i * 2, records: 700 })), subject_attendance: subjects.map((s, i) => ({ subject_id: s.id, label: s.subject_code, name: s.subject_name, percentage: 78 + i, records: 400 })), monthly_trend: [0,1,2,3,4,5].map((i) => ({ label: ['Mar 2026','Apr 2026','May 2026','Jun 2026','Jul 2026','Aug 2026'][i], percentage: 80 + i })), thresholds: rules }),
  students: async ({ search } = {}) => response(students.filter((s) => !search || `${s.full_name} ${s.roll_number}`.toLowerCase().includes(search.toLowerCase()))),
  createStudent: async (payload) => { const item = { id: Date.now(), user_id: Date.now(), ...payload, is_active: true, class_name: findClass(payload.class_id).class_name, department_name: departments.find((d) => d.id === Number(payload.department_id))?.name || 'EEE' }; students.push(item); return response(item) },
  updateStudent: async (id, payload) => { const item = findStudent(id); Object.assign(item, payload); return response(item) },
  toggleStudent: async (id) => { const item = findStudent(id); item.is_active = !item.is_active; return message('Student status updated in demo mode.') },
  faculty: async ({ search } = {}) => response(facultyMembers.filter((x) => !search || `${x.full_name} ${x.employee_id}`.toLowerCase().includes(search.toLowerCase()))),
  createFaculty: async (payload) => { const item = { id: Date.now(), user_id: Date.now(), ...payload, is_active: true, department_name: departments.find((d) => d.id === Number(payload.department_id))?.name || 'EEE' }; facultyMembers.push(item); return response(item) },
  updateFaculty: async (id, payload) => { const item = facultyMembers.find((x) => x.id === id); if (item) Object.assign(item, payload); return response(item || payload) },
  departments: async ({ search } = {}) => response(departments.filter((x) => !search || `${x.name} ${x.code}`.toLowerCase().includes(search.toLowerCase()))),
  createDepartment: async (payload) => { const item = { id: Date.now(), ...payload }; departments.push(item); return response(item) },
  removeDepartment: async () => message('Department removed in demo mode.'),
  classes: async () => response(classes),
  createClass: async (payload) => { const d = departments.find((x) => x.id === Number(payload.department_id)) || departments[0]; const item = { id: Date.now(), ...payload, class_name: `${payload.department_id === 1 ? 'EEE' : d.code} ${payload.year} ${payload.section}`, department_name: d.name, student_count: 0 }; classes.push(item); return response(item) },
  removeClass: async () => message('Class removed in demo mode.'),
  subjects: async () => response(subjects),
  createSubject: async (payload) => { const item = { id: Date.now(), ...payload, department_name: departments.find((x) => x.id === Number(payload.department_id))?.name }; subjects.push(item); return response(item) },
  updateSubject: async (id, payload) => { const item = findSubject(id); Object.assign(item, payload); return response(item) },
  academicYears: async () => response(years),
  createAcademicYear: async (payload) => { const item = { id: Date.now(), ...payload }; years.push(item); return response(item) },
  setCurrentYear: async (id) => { years.forEach((y) => { y.is_current = y.id === id }); return response(years.find((y) => y.id === id) || years[0]) },
  facultyAssignments: async () => response(teaching.map((x) => ({ ...x, faculty_name: 'Dr. Manonmani N', employee_id: 'EEE-F001' }))),
  createFacultyAssignment: async (payload) => response({ id: Date.now(), ...payload, faculty_name: 'Dr. Manonmani N', employee_id: 'EEE-F001', subject_name: findSubject(payload.subject_id).subject_name, subject_code: findSubject(payload.subject_id).subject_code, class_name: findClass(payload.class_id).class_name }),
  removeFacultyAssignment: async () => message('Teaching assignment removed in demo mode.'),
  auditLogs: async () => response([{ id: 1, user_name: 'System Administrator', action: 'attendance_saved', entity_type: 'attendance_session', entity_id: 100, description: 'Attendance saved for EEE II A', created_at: new Date().toISOString(), ip_address: '127.0.0.1' }, { id: 2, user_name: 'Dr. Manonmani N', action: 'assignment_created', entity_type: 'assignment', entity_id: 1, description: 'Created Combinational Logic Design', created_at: new Date(Date.now()-3600000).toISOString(), ip_address: '127.0.0.1' }]),
  settings: async () => response([{ id: 1, setting_key: 'attendance_safe_threshold', setting_value: '75', description: 'Minimum safe attendance percentage' }, { id: 2, setting_key: 'attendance_warning_threshold', setting_value: '65', description: 'Warning attendance percentage' }]),
  updateSetting: async (key, value) => response({ id: Date.now(), setting_key: key, setting_value: value, description: 'Demo setting' }),
}
