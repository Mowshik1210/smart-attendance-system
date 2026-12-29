# Database Design

MySQL 8 / MariaDB, InnoDB, `utf8mb4_unicode_ci`. Sixteen normalised tables.

The schema is defined by the SQLAlchemy models in `backend/app/models/` and is
also available as plain SQL in [`database/schema.sql`](../database/schema.sql).

## Entity relationships

```
departments ──┬─< classes >──┬─< students >───── users (role = student)
              │              │
              │              └─< attendance_sessions >──< attendance_records
              │                        │                        │
              ├─< subjects >───────────┤                        │
              │        │               │                        │
              └─< faculty >──< faculty_subjects                 │
                     │                                          │
                     └── users (role = faculty)                 │
                                                                │
academic_years ──< classes                          students ───┘

assignments            → subject + class + faculty
curriculum_activities  → subject + class + faculty
academic_updates       → author (user), optional target class / department
notifications          → user
audit_logs             → user (nullable, ON DELETE SET NULL)
system_settings        → standalone key/value configuration
```

## Tables

### `users`
Single account table for all three roles; `students` and `faculty` extend it.

| Column | Type | Notes |
|--------|------|-------|
| `id` | int PK | |
| `username` | varchar(64) | **unique**, indexed |
| `email` | varchar(160) | **unique**, indexed |
| `password_hash` | varchar(255) | bcrypt, never returned by the API |
| `role` | enum | `student` \| `faculty` \| `admin`, indexed |
| `full_name` | varchar(160) | |
| `phone` | varchar(20) | nullable |
| `profile_image` | varchar(255) | nullable |
| `is_active` | bool | default `1`; blocks login when `0` |
| `created_at` / `updated_at` | datetime | maintained by the database |

### `departments`
`id`, `name`, `code` (**unique**, e.g. `EEE`), `description`, `created_at`.

### `academic_years`
`id`, `name` (**unique**, e.g. `2025-2026`), `start_date`, `end_date`,
`is_current`. Exactly one row is flagged current; setting a new one clears the rest.

### `classes`
A section such as **EEE II A**.

| Column | Notes |
|--------|-------|
| `department_id`, `academic_year_id` | FK, indexed |
| `year` | `I` … `IV` |
| `section` | `A`, `B`, … |
| `semester` | 1–10 |
| `class_name` | generated as `<CODE> <YEAR> <SECTION>`, indexed |

Unique constraint `uq_class_identity` on
(`department_id`, `academic_year_id`, `year`, `section`, `semester`).

### `students`
`user_id` (**unique** FK), `roll_number` (**unique**, indexed),
`register_number` (**unique**, indexed), `class_id`, `department_id`,
`academic_year_id`, `admission_year`.

### `faculty`
`user_id` (**unique** FK), `employee_id` (**unique**, indexed),
`department_id`, `designation`.

### `subjects`
`subject_code` (**unique**, indexed), `subject_name` (indexed), `credits`,
`semester`, `department_id`, `is_active`.

### `faculty_subjects`
The authorization backbone: it decides which faculty may mark attendance and
publish content for which subject and class.

Unique constraint `uq_faculty_subject_class_year` on
(`faculty_id`, `subject_id`, `class_id`, `academic_year_id`).

### `attendance_sessions`
One class period.

| Column | Notes |
|--------|-------|
| `subject_id`, `class_id`, `faculty_id` | FK, all indexed |
| `session_date` | date, indexed |
| `start_time`, `end_time` | time |
| `topic` | nullable |

* Unique `uq_session_slot` on (`subject_id`, `class_id`, `session_date`, `start_time`)
  — **duplicate sessions are impossible at the database level**.
* Composite indexes `ix_session_class_date`, `ix_session_subject_date`.

### `attendance_records`
One row per student per session.

| Column | Notes |
|--------|-------|
| `session_id`, `student_id` | FK, indexed |
| `status` | enum `present` \| `absent` \| `late` \| `excused` |
| `marked_at` | auto-updated timestamp |
| `marked_by` | FK → `users.id`, `ON DELETE SET NULL` |

* Unique `uq_attendance_session_student` on (`session_id`, `student_id`)
  — **a student can never be marked twice for the same period**.
* Composite index `ix_attendance_student_status` for percentage aggregation.

### `assignments`
`subject_id`, `class_id`, `faculty_id`, `title`, `description`, `due_date`
(indexed), `attachment_url`, `created_at`, `updated_at`.
Composite index `ix_assignment_class_due` on (`class_id`, `due_date`).

Status (`upcoming` / `due_soon` / `overdue`) is **derived** from `due_date` at
read time, so it can never drift out of date.

### `curriculum_activities`
`subject_id`, `class_id`, `faculty_id`, `title`, `description`, `activity_date`
(indexed), `activity_type` enum: `lecture`, `laboratory`, `seminar`, `workshop`,
`project`, `assessment`, `event`, `other`.

### `academic_updates`
`title`, `content`, `created_by`, `target_class_id`, `target_department_id`,
`published_at` (indexed), `expires_at`, `priority` enum
(`low`, `normal`, `high`, `urgent`).

Targeting: a class id limits the update to that class; a department id limits it
to that department; both `NULL` means the whole institution. Expired rows are
filtered out for students automatically.

### `notifications`
`user_id` (indexed), `title`, `message`, `notification_type` enum
(`assignment`, `activity`, `update`, `attendance`, `announcement`, `system`),
`link`, `is_read` (default `0`), `delivered_push` (default `0`, reserved for a
future push worker), `created_at` (indexed).
Composite index `ix_notification_user_read` on (`user_id`, `is_read`) powers the
unread badge.

### `audit_logs`
`user_id` (nullable), `action` (indexed), `entity_type`, `entity_id`,
`description`, `created_at` (indexed), `ip_address`.
Composite index `ix_audit_entity` on (`entity_type`, `entity_id`).

Logged actions include `login`, `logout`, `attendance_session_created`,
`attendance_saved`, `attendance_edited`, `assignment_created/updated/deleted`,
`activity_created/updated/deleted`, `update_published/deleted`,
`student_created/updated`, `faculty_created/updated`, `faculty_assigned`,
`setting_updated`, `password_change`.

### `system_settings`
Runtime configuration as `setting_key` (**unique**) / `setting_value`.

| Key | Default | Purpose |
|-----|---------|---------|
| `attendance_safe_threshold` | `75` | At or above this percentage → SAFE |
| `attendance_warning_threshold` | `65` | At or above → WARNING, below → CRITICAL |
| `attendance_excused_ignored` | `true` | Exclude excused periods from the total |
| `attendance_late_counts_present` | `true` | Count a late arrival as attended |
| `institution_name` | Smart Campus Institute of Technology | Display name |

## Attendance calculation

```
attended    = present + late              (when late_counts_present)
applicable  = total_records − excused     (when excused_ignored)
percentage  = attended ÷ applicable × 100
```

Worked example from the specification: total 20, present 17, absent 3 →
`17 ÷ 20 × 100 = 85%`. This case is asserted in
`backend/tests/test_attendance.py`.

## Index summary

| Table | Indexes |
|-------|---------|
| `users` | `username` U, `email` U, `role` |
| `students` | `roll_number` U, `register_number` U, `user_id` U, `class_id`, `department_id` |
| `faculty` | `employee_id` U, `user_id` U, `department_id` |
| `subjects` | `subject_code` U, `subject_name`, `department_id` |
| `classes` | `class_name`, `department_id`, `academic_year_id`, identity U |
| `faculty_subjects` | `faculty_id`, `subject_id`, `class_id`, combination U |
| `attendance_sessions` | `session_date`, `subject_id`, `class_id`, `faculty_id`, slot U, 2 composite |
| `attendance_records` | `session_id`, `student_id`, (session,student) U, (student,status) |
| `assignments` | `subject_id`, `class_id`, `faculty_id`, `due_date`, (class,due) |
| `curriculum_activities` | `subject_id`, `class_id`, `faculty_id`, `activity_date`, (class,date) |
| `academic_updates` | `created_by`, `target_class_id`, `target_department_id`, `published_at` |
| `notifications` | `user_id`, `created_at`, (user,is_read) |
| `audit_logs` | `user_id`, `action`, `created_at`, (entity_type,entity_id) |

`U` = unique.

## Referential integrity

* Deleting a **user** cascades to their student/faculty profile.
* Deleting a **session** cascades to its attendance records.
* Deleting a **class** or **subject** cascades to sessions, assignments and activities.
* `attendance_records.marked_by` and `audit_logs.user_id` use `ON DELETE SET NULL`
  so history survives even if an account is removed.
* Departments and classes that still contain students **cannot** be deleted; the
  API returns `409` with an explanation.

## Creating the schema

```bash
# Option A — from the application (recommended)
cd backend && python -m scripts.init_db

# Option B — plain SQL
mysql -u root -p < database/schema.sql
```

Demo data:

```bash
cd backend && python -m scripts.seed_data --reset   # full 6-week dataset
# or
mysql -u root -p < database/seed.sql                # core records only
```
