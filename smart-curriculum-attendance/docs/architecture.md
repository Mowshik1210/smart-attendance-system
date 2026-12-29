# System Architecture

Smart Curriculum Activity and Attendance App — VIGYAN '26 Project Expo, Team INNOVATORS.

## 1. Three-layer architecture

```
┌──────────────────────────────────────────────────────────────┐
│  PRESENTATION LAYER                                          │
│  React 19 + Vite · React Router · Axios · Recharts           │
│  Pages · Layouts · Reusable components · Auth context        │
└───────────────────────────┬──────────────────────────────────┘
                            │  HTTPS / REST + JWT (Bearer)
                            ▼
┌──────────────────────────────────────────────────────────────┐
│  APPLICATION LAYER  (FastAPI)                                │
│                                                              │
│  Routers      → HTTP surface, validation, status codes       │
│  Dependencies → authentication + role-based authorization    │
│  Schemas      → Pydantic request/response contracts          │
│  Services     → attendance, notifications, audit, settings   │
└───────────────────────────┬──────────────────────────────────┘
                            │  SQLAlchemy 2.0 ORM
                            ▼
┌──────────────────────────────────────────────────────────────┐
│  DATA LAYER                                                  │
│  MySQL 8 / MariaDB · 16 normalised tables                    │
│  Indexes · unique constraints · foreign keys                 │
└──────────────────────────────────────────────────────────────┘
```

The frontend **never** connects to MySQL. Every read and write goes through the
REST API, so authorization and validation cannot be bypassed by the client.

## 2. Request lifecycle

A faculty member saving attendance:

1. **Browser** → `POST /api/attendance/records` with `Authorization: Bearer <jwt>`.
2. **CORS middleware** confirms the origin is allowed.
3. **`get_current_user`** decodes the JWT, loads the user, rejects inactive accounts.
4. **`require_faculty_or_admin`** enforces the role.
5. **Router** validates the payload against `AttendanceBulkCreate` (Pydantic).
6. **`_authorize_session_scope`** confirms the faculty actually teaches that
   subject for that class — ownership is never trusted from the client.
7. **Business rules** run: students must belong to the class, no duplicate
   students in the request, existing records are updated rather than duplicated.
8. **Audit service** appends an `attendance_saved` entry.
9. **Single transaction** commits records + audit together.
10. **Response** returns a friendly summary message.

## 3. Backend layout

```
backend/app/
├── main.py            FastAPI app, CORS, exception handlers, health, routers
├── config.py          Pydantic settings loaded from environment variables
├── database.py        Engine, session factory, declarative Base, get_db()
├── models/            SQLAlchemy ORM models
│   ├── base.py            Enums (roles, statuses, priorities) + timestamp mixin
│   ├── organization.py    users, departments, years, classes, students,
│   │                      faculty, subjects, faculty_subjects
│   ├── attendance.py      attendance_sessions, attendance_records
│   └── academics.py       assignments, activities, updates, notifications,
│                          audit_logs, system_settings
├── schemas/           Pydantic request/response models + custom email type
├── routers/           auth, students, faculty, attendance, assignments,
│                      activities, updates, notifications, reports, admin,
│                      reference
├── services/          attendance_service, notification_service,
│                      audit_service, settings_service
├── dependencies/      auth.py — current user, RoleChecker, client IP
└── utils/             security.py (bcrypt + JWT), serializers.py
```

**Why services exist.** Attendance mathematics lives in one module
(`attendance_service`) used by student views, faculty statistics, reports and
admin analytics. There is a single definition of "attendance percentage", so
every screen agrees. This is also the natural seam for a future analytics or
prediction module.

## 4. Frontend layout

```
frontend/src/
├── main.jsx           Providers: Router → Toast → Auth → App
├── App.jsx            Route table + ProtectedRoute (role guard)
├── layouts/           DashboardLayout — sidebar, topbar, mobile drawer
├── pages/             Login, Notifications, Profile, NotFound
│   ├── student/       Dashboard, Attendance, AttendanceDetail, Assignments,
│   │                  Activities, Updates
│   ├── faculty/       Dashboard, Classes, MarkAttendance, AttendanceHistory,
│   │                  Assignments, Activities, Updates, Reports
│   └── admin/         Dashboard, Students, Faculty, Departments, Classes,
│                      Subjects, FacultyAssignments, Reports, AcademicYears,
│                      Settings
├── components/        UI.jsx (Card, StatCard, ProgressRing, Select, Field…),
│                      States.jsx (Loading/Empty/Error/AsyncSection),
│                      Modal.jsx, NotificationBell.jsx
├── context/           AuthContext (session), ToastContext (feedback)
├── hooks/             useApi (loading/error/data), useDebounced (search)
├── services/          api.js (axios + interceptors), endpoints.js (API map)
└── utils/             format.js — dates, statuses, colours, sorting
```

### State handling

* **Server state** is fetched per screen through `useApi`, which always exposes
  `loading`, `error`, `data` and `refetch`. `AsyncSection` renders the matching
  loading / error / empty / content state, so no screen can go blank.
* **Session state** lives in `AuthContext`. The JWT is kept in `localStorage`
  and re-validated against `GET /api/auth/me` on every page load.
* **Feedback** is centralised in `ToastContext`.

## 5. Authentication and authorization

* Passwords are hashed with **bcrypt** (cost 12). Plain text is never stored,
  and `password_hash` is excluded from every response schema.
* Login accepts an **email or username**; the role is read from the stored
  account, never chosen by the client.
* The JWT carries `sub` (user id), `role`, `iat` and `exp`.
* Frontend routes are guarded by `ProtectedRoute`, which is **convenience only**.
  The backend independently enforces the same rules on every endpoint.
* A `401` from any request (expired token) clears the session and returns the
  user to the login screen with an explanatory message.

Authorization layers:

| Layer | Mechanism |
|-------|-----------|
| Role | `RoleChecker(UserRole.faculty, …)` dependency |
| Ownership | `faculty_teaches(faculty_id, subject_id, class_id)` |
| Record scope | Students may only read their own rows |
| Data scope | Queries are filtered by class/faculty before returning |

## 6. Attendance calculation

Implemented once in `services/attendance_service.py`:

```
attended     = present + late            (late counts as attended)
applicable   = total_records − excused   (excused excluded by default)
percentage   = attended / applicable × 100
```

Status thresholds are read from the `system_settings` table
(`attendance_safe_threshold`, `attendance_warning_threshold`), so an
administrator can change them at runtime without touching any code, and the
frontend receives the thresholds with each response instead of hard-coding them.

## 7. Notifications

`notification_service` fans a message out to a user list, a class or a role and
writes one row per recipient. Notifications are created inside the same
transaction as the triggering action, so an assignment and its notifications
either both exist or neither does.

The `notifications` table carries a `delivered_push` flag that is unused today.
A future push worker can select undelivered rows and mark them sent — no schema
redesign required.

## 8. Auditability

`audit_service.record_audit()` is called for logins, attendance creation and
edits, content publication, user management and settings changes. Each entry
stores who, what, which entity, when and the client IP. Attendance edits record
the human-readable before/after transition, for example:

> Prof. Anitha Ravi changed Bhuvaneswari L (22EEEA001) from absent to present
> for Digital Electronics on 2026-08-16 — reason: produced an OD letter

## 9. Error handling

| Condition | Response |
|-----------|----------|
| Validation failure | `422` with per-field messages |
| Duplicate record | `409` with a plain-language explanation |
| Unauthorized role | `403` |
| Expired/invalid token | `401`, frontend signs the user out |
| Database failure | `503`, details logged server-side only |
| Unexpected error | `500` "Something went wrong. Please try again." |

Stack traces are written to the server log and never returned to the client.

## 10. Performance

* Indexes on every foreign key plus composite indexes for the hot paths
  (`class_id + session_date`, `student_id + status`, `user_id + is_read`).
* Aggregation is done in SQL with `COUNT`/`SUM(CASE …)` rather than loading
  records into Python.
* Connection pooling with `pool_pre_ping` to survive idle disconnects.
* List endpoints accept `limit`/`offset`, and filtering happens server-side.

## 11. Extension points

| Planned feature | Where it plugs in |
|-----------------|-------------------|
| Push notifications | `notification_service` + `notifications.delivered_push` |
| QR / face attendance | New router that reuses the attendance service |
| Assignment submission | New `assignment_submissions` table + router |
| Flutter mobile app | Consumes the same REST API |
| Attendance prediction | Reads from `attendance_service` aggregates |
| Parent portal | New role in `UserRole` + scoped read endpoints |
