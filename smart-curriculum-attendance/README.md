# Smart Curriculum Activity and Attendance App

One centralised platform for college attendance, curriculum activities and
academic updates — with role-based portals for students, faculty and management.

**VIGYAN '26 Project Expo** · Category: Software · Team **INNOVATORS**
Department of EEE · Year II · Section A · Mentor: **Dr. MANONMANI N**

| Team member | Register number |
|-------------|-----------------|
| BHUVANESWARI L | 717825E111 |
| HARIHARAN C | 717825E125 |
| PRADEEPA S | 717825E143 |
| RAKESH R | 717825E147 |
| SANJAY S | 717825E150 |

---

## Contents

1. [Overview](#overview) · 2. [Features](#features) · 3. [Screenshots](#screenshots)
4. [Architecture](#architecture) · 5. [Tech stack](#tech-stack)
6. [Database schema](#database-schema) · 7. [User roles](#user-roles)
8. [Installation](#installation) · 9. [Running the application](#running-the-application)
10. [Demo credentials](#demo-credentials) · 11. [Demo walkthrough](#demo-walkthrough)
12. [API documentation](#api-documentation) · 13. [Testing](#testing)
14. [Project structure](#project-structure) · 15. [Security](#security)
16. [Limitations](#current-limitations) · 17. [Future enhancements](#future-enhancements)

---

## Overview

Attendance registers and academic notices are still largely paper-driven.
Students rarely know their real attendance percentage until it is too late to
recover, and faculty spend hours consolidating registers into reports.

This application replaces that process with a single database-backed system:

* **Faculty** mark a full class in seconds and instantly get statistics and reports.
* **Students** see live subject-wise attendance with a clear SAFE / WARNING /
  CRITICAL status, plus their assignments, activities and announcements.
* **Management** get institution-wide analytics computed from real records.

Everything shown in the interface is read from MySQL through the REST API.
There are no mock responses, no hard-coded dashboard numbers, and no
`localStorage` database.

---

## Features

### Student portal
* Dashboard with overall attendance ring, subject bars and live counters
* Subject-wise attendance table with search, status filter and column sorting
* Per-subject drill-down: class-by-class history and cumulative trend chart
* Attendance warning banners driven by configurable thresholds
* Assignments with `upcoming` / `due soon` / `overdue` status
* Curriculum activity timeline grouped by date
* Academic updates with priority indicators
* Notification centre with unread badge, mark-as-read and mark-all
* Profile page with a working password change
* CSV export of a personal attendance report

### Faculty portal
* Dashboard: assigned classes, subjects, today's sessions, total students, live
  attendance percentage and a six-week trend chart
* **Mark attendance** — pick class → subject → date → period, create the session,
  then mark each student Present / Absent / Late / Excused
* Bulk *All present* / *All absent*, student search, live summary strip and a
  confirmation dialog before saving
* Attendance history with filters, plus in-place correction of any record
  (audited and the student is notified)
* Create, edit and delete assignments and curriculum activities
* Publish academic updates to a class
* Reports with a distribution chart and CSV **and** PDF export
* Class rosters for assigned classes only

### Administration
* Institution dashboard: students, faculty, departments, subjects, average
  attendance, students below threshold, plus department / class / subject and
  six-month trend charts
* Full management of students, faculty, departments, classes, subjects and
  academic years
* Faculty-to-subject-and-class assignment (this is what authorises attendance marking)
* Institution-wide attendance report, filterable to *below threshold only*, CSV export
* Runtime system settings — change the attendance thresholds and every screen updates
* Audit log viewer: who did what, when, from which IP

### Cross-cutting
* JWT authentication with session persistence and expiry handling
* Role-based authorization enforced on **every** backend endpoint
* Duplicate-proof attendance at the database level
* Audit logging for all sensitive actions
* Loading, empty, error and success states on every data-driven screen
* Toast notifications, accessible modals, keyboard-friendly forms
* Fully responsive: desktop, laptop, tablet and mobile

---

## Screenshots

Captured from the running application with seeded data
(`docs/screenshots/`):

| | |
|---|---|
| ![Login](docs/screenshots/01-login.png) **Login** | ![Student dashboard](docs/screenshots/02-student-dashboard.png) **Student dashboard** |
| ![Student attendance](docs/screenshots/03-student-attendance.png) **Subject-wise attendance** | ![Subject detail](docs/screenshots/24-demo-subject-detail.png) **Attendance history & trend** |
| ![Faculty dashboard](docs/screenshots/08-faculty-dashboard.png) **Faculty dashboard** | ![Mark attendance](docs/screenshots/19-demo-marking.png) **Marking attendance** |
| ![Confirmation](docs/screenshots/20-demo-confirm.png) **Save confirmation** | ![Faculty reports](docs/screenshots/11-faculty-reports.png) **Reports & export** |
| ![Admin dashboard](docs/screenshots/13-admin-dashboard.png) **Institution analytics** | ![Admin reports](docs/screenshots/15-admin-reports.png) **Institution report** |
| ![Mobile dashboard](docs/screenshots/17-mobile-student-dashboard.png) **Mobile** | ![Mobile navigation](docs/screenshots/27-mobile-navigation.png) **Mobile navigation** |

---

## Architecture

```
React (Vite)  ──REST/JSON + JWT──>  FastAPI  ──SQLAlchemy ORM──>  MySQL
   browser                        routers → services → models      16 tables
```

The frontend never touches the database. Authorization, validation and all
business rules live in the backend, so they cannot be bypassed from the client.

Full details: **[docs/architecture.md](docs/architecture.md)**

---

## Tech stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 19, Vite, React Router 7, Axios, Recharts, Lucide icons, plain CSS design system |
| Backend | Python 3.11+, FastAPI, Pydantic v2, SQLAlchemy 2.0, Uvicorn |
| Database | MySQL 8 (MariaDB 10.6+ compatible) via PyMySQL |
| Security | bcrypt password hashing, JWT (python-jose), role dependencies, CORS |
| Reports | CSV (stdlib `csv`), PDF (ReportLab) |
| Testing | pytest + FastAPI TestClient against a real MySQL test database |

---

## Database schema

Sixteen normalised tables:

`users` · `departments` · `academic_years` · `classes` · `students` · `faculty` ·
`subjects` · `faculty_subjects` · `attendance_sessions` · `attendance_records` ·
`assignments` · `curriculum_activities` · `academic_updates` · `notifications` ·
`audit_logs` · `system_settings`

Key integrity rules:

* `uq_session_slot` on (`subject_id`, `class_id`, `session_date`, `start_time`)
  — a duplicate class period cannot be created.
* `uq_attendance_session_student` on (`session_id`, `student_id`)
  — a student cannot be marked twice for the same period.
* Indexes on every foreign key plus composite indexes on the hot query paths.

### Attendance calculation

```
attended   = present + late            (late counts as attended)
applicable = total − excused           (excused excluded by default)
percentage = attended / applicable × 100
```

| Status | Default range |
|--------|---------------|
| **SAFE** | ≥ 75 % |
| **WARNING** | 65 % – 74.99 % |
| **CRITICAL** | < 65 % |

Thresholds live in the `system_settings` table and are editable at runtime from
**Admin → Settings**; the API returns them with every attendance response so the
frontend never hard-codes them.

Full details: **[docs/database.md](docs/database.md)**

---

## User roles

| Capability | Student | Faculty | Admin |
|------------|:-------:|:-------:|:-----:|
| View own attendance, assignments, activities, updates | ✅ | — | — |
| Mark / edit attendance | ❌ | ✅ *assigned classes only* | ✅ |
| Create assignments, activities, updates | ❌ | ✅ *own subjects* | ✅ |
| Class and subject reports | ❌ | ✅ *own classes* | ✅ |
| Institution analytics and reports | ❌ | ❌ | ✅ |
| Manage students, faculty, departments, classes, subjects | ❌ | ❌ | ✅ |
| Assign faculty to subjects | ❌ | ❌ | ✅ |
| System settings and audit log | ❌ | ❌ | ✅ |

---

## Installation

### Prerequisites

* **Python 3.11+**
* **Node.js 18+**
* **MySQL 8** (or MariaDB 10.6+) running locally

### 1. Get the project

```bash
git clone <repository-url>
cd smart-curriculum-attendance
```

### 2. Create the database

```sql
CREATE DATABASE smart_curriculum CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'scaa'@'localhost' IDENTIFIED BY 'your_password_here';
GRANT ALL PRIVILEGES ON smart_curriculum.* TO 'scaa'@'localhost';
FLUSH PRIVILEGES;
```

### 3. Backend setup

```bash
cd backend

python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate

pip install -r requirements.txt

cp .env.example .env
```

Edit `backend/.env`:

```ini
DATABASE_URL=mysql+pymysql://scaa:your_password_here@127.0.0.1:3306/smart_curriculum
SECRET_KEY=<paste a long random string>
ACCESS_TOKEN_EXPIRE_MINUTES=480
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
```

Generate a strong secret key:

```bash
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

Create the tables and load demo data:

```bash
python -m scripts.init_db            # creates all 16 tables
python -m scripts.seed_data --reset  # loads the full demo dataset
```

The seeder prints a summary and the demo credentials. It creates an EEE
department, class **EEE II A**, six subjects, four faculty, 34 students and about
six weeks of realistic attendance (2,000+ records), plus assignments,
activities, updates and notifications.

> Plain-SQL alternative: `mysql -u root -p < database/schema.sql` followed by
> `mysql -u root -p < database/seed.sql` (core records only, no attendance history).

### 4. Frontend setup

```bash
cd ../frontend
npm install
cp .env.example .env
```

`VITE_API_BASE_URL` can stay empty in development — the Vite dev server proxies
`/api` to `http://127.0.0.1:8000`. For production, set it to your API origin.

---

## Running the application

Two terminals:

**Terminal 1 — backend**

```bash
cd backend
source .venv/bin/activate
uvicorn app.main:app --reload --port 8000
```

**Terminal 2 — frontend**

```bash
cd frontend
npm run dev
```

| Service | URL |
|---------|-----|
| Application | <http://localhost:5173> |
| API | <http://localhost:8000> |
| API docs (Swagger) | <http://localhost:8000/docs> |
| Health check | <http://localhost:8000/api/health> → `{"status":"ok"}` |

Production build of the frontend:

```bash
npm run build && npm run preview
```

Production-style backend start:

```bash
uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 4
```

---

## Demo credentials

| Role | Email | Password |
|------|-------|----------|
| Admin | `admin@smartcampus.local` | `Demo@123` |
| Faculty | `faculty@smartcampus.local` | `Demo@123` |
| Student | `student@smartcampus.local` | `Demo@123` |

You may also sign in with the usernames `admin`, `faculty` and `student`.
The login screen has one-click buttons for each demo account.

> ⚠️ **Development only.** These are seeded, publicly documented credentials.
> Change every password (and `SECRET_KEY`) before using this system with real
> student data.

---

## Demo walkthrough

The full expo demonstration, all backed by the live database:

1. Open <http://localhost:5173> — the login screen.
2. Sign in as **faculty**.
3. The faculty dashboard shows assigned classes, today's sessions and the
   attendance trend.
4. Go to **Mark Attendance** and choose **EEE II A** → a subject → today's date.
5. **Create session** — a duplicate period is rejected with a clear message.
6. Mark students; use *All present* then adjust individuals to Absent / Late / Excused.
7. **Save attendance** and confirm in the summary dialog (totals shown before writing).
8. Open **Reports** to see the updated statistics, then export CSV or PDF.
9. **Logout.**
10. Sign in as **student**.
11. The student dashboard already reflects the new attendance percentage.
12. Open **My Attendance** for the subject-wise breakdown.
13. Click any subject for its class-by-class history and trend chart.
14. Open **Assignments** — the assignment the faculty published is listed.
15. Open **Activities** for the curriculum timeline.
16. Open **Academic Updates** for prioritised announcements.
17. Open **Notifications** — an entry generated by the faculty's action is waiting.
18. **Logout** and sign in as **admin**.
19. The institution dashboard shows the updated averages, charts and audit trail.

This exact sequence is exercised automatically by the browser script used during
development, and every backend step is covered by the test suite.

---

## API documentation

FastAPI generates interactive documentation automatically:

* **Swagger UI** — <http://localhost:8000/docs> (click **Authorize** and paste a token)
* **ReDoc** — <http://localhost:8000/redoc>
* **OpenAPI JSON** — <http://localhost:8000/openapi.json>

81 endpoints across Authentication, Student, Faculty, Attendance, Assignments,
Activities, Updates, Notifications, Reports, Admin and Reference Data.

A written reference with worked examples and the full authorization matrix is in
**[docs/api.md](docs/api.md)**.

---

## Testing

The suite runs against a **real MySQL database**, so unique constraints, enums
and foreign keys are genuinely exercised.

```bash
# one-time: create the test database
mysql -u root -p -e "CREATE DATABASE smart_curriculum_test CHARACTER SET utf8mb4;
GRANT ALL PRIVILEGES ON smart_curriculum_test.* TO 'scaa'@'localhost';"

cd backend
source .venv/bin/activate
pytest                      # all tests
pytest -v                   # verbose
pytest tests/test_attendance.py
pytest -k authorization
```

Point the tests at a different database with `TEST_DATABASE_URL`.

**73 tests, all passing:**

| File | Covers |
|------|--------|
| `test_auth.py` (10) | Valid/invalid login, email + username, case-insensitivity, missing and malformed tokens, `/me` context, logout, health |
| `test_authorization.py` (12) | Students blocked from admin APIs, faculty blocked from admin APIs, faculty blocked from unassigned subjects and unrelated classes, students blocked from other students' data, admin access confirmed |
| `test_attendance.py` (25) | Percentage maths (including the spec's 20/17/3 → 85 % example), late/excused rules, threshold classification, session creation, duplicate session rejection, future-date and time-order validation, roster, saving, idempotent re-save, duplicate student rejection, cross-class rejection, edit + audit trail, live percentage updates |
| `test_content.py` (13) | Assignment create/update/delete, student visibility, overdue flag, notification fan-out, activity and update publication, class targeting, mark-read, mark-all-read, notification isolation |
| `test_reports_admin.py` (13) | Report data, CSV column contract, student export, institution report, live dashboard counts, student creation and login, duplicate and validation rejection, faculty assignment, runtime threshold changes, audit log, reference data |

Frontend verification was performed with a headless browser driving the real UI
through the complete demo flow (login → mark attendance → save → student view →
admin analytics) with **zero console errors**.

---

## Project structure

```
smart-curriculum-attendance/
├── frontend/
│   ├── src/
│   │   ├── components/      Modal, NotificationBell, States, UI primitives
│   │   ├── pages/           Login, Notifications, Profile, NotFound
│   │   │   ├── student/     Dashboard, Attendance, AttendanceDetail,
│   │   │   │                Assignments, Activities, Updates
│   │   │   ├── faculty/     Dashboard, Classes, MarkAttendance,
│   │   │   │                AttendanceHistory, Assignments, Activities,
│   │   │   │                Updates, Reports
│   │   │   └── admin/       Dashboard, Students, Faculty, Departments,
│   │   │                    Classes, Subjects, FacultyAssignments, Reports,
│   │   │                    AcademicYears, Settings
│   │   ├── layouts/         DashboardLayout (sidebar + topbar + mobile drawer)
│   │   ├── context/         AuthContext, ToastContext
│   │   ├── hooks/           useApi, useDebounced
│   │   ├── services/        api.js (axios + interceptors), endpoints.js
│   │   ├── utils/           format.js
│   │   ├── App.jsx          Routes + role guards
│   │   └── main.jsx
│   ├── public/
│   ├── vite.config.js       Dev proxy to the API
│   ├── .env.example
│   └── README.md
│
├── backend/
│   ├── app/
│   │   ├── main.py          App, CORS, error handlers, health, routers
│   │   ├── config.py        Environment-driven settings
│   │   ├── database.py      Engine, session, Base
│   │   ├── models/          base, organization, attendance, academics
│   │   ├── schemas/         Pydantic contracts + custom email type
│   │   ├── routers/         11 routers
│   │   ├── services/        attendance, notification, audit, settings
│   │   ├── dependencies/    auth.py (current user + RoleChecker)
│   │   └── utils/           security.py, serializers.py
│   ├── scripts/             init_db.py, seed_data.py
│   ├── tests/               conftest + 5 test modules (73 tests)
│   ├── requirements.txt
│   ├── pytest.ini
│   ├── .env.example
│   └── README.md
│
├── database/
│   ├── schema.sql           All 16 tables, verified against a clean database
│   └── seed.sql             Core reference data
│
├── docs/
│   ├── architecture.md
│   ├── api.md
│   ├── database.md
│   └── screenshots/
│
├── .gitignore
└── README.md
```

---

## Security

* **Passwords** hashed with bcrypt (cost 12); plain text is never stored and
  `password_hash` is absent from every response schema.
* **JWT** access tokens signed with a secret loaded from the environment; expiry
  is enforced and a `401` cleanly signs the user out.
* **Role checks** are dependencies on every protected endpoint. Frontend route
  guards are convenience only — the backend is the authority.
* **Ownership checks**: faculty may only act on subject/class pairs assigned to
  them; students may only read their own records.
* **SQL injection** is prevented by exclusive use of the SQLAlchemy ORM with
  bound parameters — no string-built SQL anywhere.
* **Input validation** on both sides: Pydantic on the server, inline field
  validation in the browser.
* **CORS** restricted to configured origins.
* **Safe errors**: stack traces are logged server-side; clients receive short,
  friendly messages.
* **Audit logging** for logins, attendance changes, content publication, user
  management and settings changes.
* **No secrets in source**: `.env` files are git-ignored and only `.env.example`
  templates are committed.

---

## Current limitations

Stated honestly — these are **not** implemented:

* **Assignment submission.** Students can view assignment details only; there is
  no upload or grading workflow. `attachment_url` stores a reference link that
  faculty provide.
* **Push notifications.** Notifications are in-app only. The schema carries a
  `delivered_push` flag so a push worker can be added without redesign.
* **File uploads.** No file storage; attachments are links.
* **Timetable module.** Faculty choose the period time when creating a session;
  there is no stored weekly timetable.
* **Email / SMS.** No outbound messaging.
* **Password reset by email.** Users change their own password once signed in;
  an administrator must reset a forgotten one.
* **Refresh tokens.** A single access token is used; when it expires the user
  signs in again.
* **QR, biometric or face-recognition attendance.** Marking is manual.

---

## Future enhancements

* Flutter mobile application against the same REST API
* Firebase Cloud Messaging push notifications
* QR-code and face-recognition attendance capture
* Assignment submission, grading and feedback
* Parent portal with attendance alerts
* Timetable integration and automatic session creation
* Attendance-risk prediction and early-warning analytics
* Automated SMS/email alerts for low attendance
* College ERP and examination-system integration
* Biometric device integration

---

## Acknowledgements

Developed by **Team INNOVATORS**, Department of Electrical and Electronics
Engineering, under the guidance of **Dr. MANONMANI N**, for the
**VIGYAN '26 Project Expo**.
