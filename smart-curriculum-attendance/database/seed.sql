-- =============================================================================
--  Smart Curriculum Activity and Attendance App — reference seed data
--  VIGYAN '26 Project Expo · Team INNOVATORS · Department of EEE
--
--  RECOMMENDED: use the Python seeder instead. It generates six weeks of
--  realistic attendance (2,000+ records) and correctly bcrypt-hashes every
--  password:
--
--     cd backend && python -m scripts.seed_data --reset
--
--  This SQL file creates the same core structure (department, academic year,
--  class, subjects, faculty, demo accounts) for environments where only a MySQL
--  client is available. Attendance history is NOT generated here.
--
--  Usage:
--     mysql -u root -p < database/schema.sql
--     mysql -u root -p < database/seed.sql
--
--  DEVELOPMENT ONLY — the password hash below corresponds to "Demo@123".
--  Change every password before using this system with real data.
-- =============================================================================

USE smart_curriculum;

SET FOREIGN_KEY_CHECKS = 0;
TRUNCATE TABLE attendance_records;
TRUNCATE TABLE attendance_sessions;
TRUNCATE TABLE assignments;
TRUNCATE TABLE curriculum_activities;
TRUNCATE TABLE academic_updates;
TRUNCATE TABLE notifications;
TRUNCATE TABLE audit_logs;
TRUNCATE TABLE faculty_subjects;
TRUNCATE TABLE students;
TRUNCATE TABLE faculty;
TRUNCATE TABLE subjects;
TRUNCATE TABLE classes;
TRUNCATE TABLE academic_years;
TRUNCATE TABLE departments;
TRUNCATE TABLE users;
TRUNCATE TABLE system_settings;
SET FOREIGN_KEY_CHECKS = 1;

-- bcrypt hash of the development password "Demo@123"
SET @demo_hash = '$2b$12$ecCDtIsC/GJ/zyLM0vUhXeWAHkksGV9jlGJwhYNd7GhFrQLQbt6D2';

-- ----------------------------------------------------------------- departments
INSERT INTO departments (id, name, code, description) VALUES
  (1, 'Electrical and Electronics Engineering', 'EEE', 'Department of EEE'),
  (2, 'Computer Science and Engineering', 'CSE', 'Department of CSE'),
  (3, 'Mechanical Engineering', 'MECH', 'Department of Mechanical Engineering');

-- -------------------------------------------------------------- academic years
INSERT INTO academic_years (id, name, start_date, end_date, is_current) VALUES
  (1, '2025-2026', '2025-07-01', '2026-04-30', 1),
  (2, '2024-2025', '2024-07-01', '2025-04-30', 0);

-- --------------------------------------------------------------------- classes
INSERT INTO classes (id, department_id, academic_year_id, year, section, semester, class_name) VALUES
  (1, 1, 1, 'II', 'A', 3, 'EEE II A'),
  (2, 1, 1, 'II', 'B', 3, 'EEE II B'),
  (3, 2, 1, 'II', 'A', 3, 'CSE II A');

-- -------------------------------------------------------------------- subjects
INSERT INTO subjects (id, subject_code, subject_name, credits, semester, department_id, is_active) VALUES
  (1, 'EE23301', 'Digital Electronics',          4, 3, 1, 1),
  (2, 'EE23302', 'Electrical Machines',          4, 3, 1, 1),
  (3, 'EE23303', 'Signals and Systems',          3, 3, 1, 1),
  (4, 'EE23304', 'Embedded Systems',             3, 3, 1, 1),
  (5, 'MA23301', 'Engineering Mathematics III',  4, 3, 2, 1),
  (6, 'EC23301', 'Electronic Devices',           3, 3, 1, 1);

-- ----------------------------------------------------------------------- users
INSERT INTO users (id, username, email, password_hash, role, full_name, phone, is_active) VALUES
  (1, 'admin',   'admin@smartcampus.local',      @demo_hash, 'admin',   'System Administrator', '9840000001', 1),
  (2, 'eee001',  'manonmani@smartcampus.local',  @demo_hash, 'faculty', 'Dr. Manonmani N',      '9840010000', 1),
  (3, 'eee002',  'rajeshwari@smartcampus.local', @demo_hash, 'faculty', 'Prof. Rajeshwari K',   '9840010001', 1),
  (4, 'eee003',  'senthil@smartcampus.local',    @demo_hash, 'faculty', 'Dr. Senthil Kumar V',  '9840010002', 1),
  (5, 'faculty', 'faculty@smartcampus.local',    @demo_hash, 'faculty', 'Prof. Anitha Ravi',    '9840010099', 1),
  (6, 'student', 'student@smartcampus.local',    @demo_hash, 'student', 'Bhuvaneswari L',       '9000000001', 1),
  (7, '22eeea002', '22eeea002@smartcampus.local', @demo_hash, 'student', 'Hariharan C',         '9000000002', 1),
  (8, '22eeea003', '22eeea003@smartcampus.local', @demo_hash, 'student', 'Pradeepa S',          '9000000003', 1),
  (9, '22eeea004', '22eeea004@smartcampus.local', @demo_hash, 'student', 'Rakesh R',            '9000000004', 1),
  (10,'22eeea005', '22eeea005@smartcampus.local', @demo_hash, 'student', 'Sanjay S',            '9000000005', 1);

-- --------------------------------------------------------------------- faculty
INSERT INTO faculty (id, user_id, employee_id, department_id, designation) VALUES
  (1, 2, 'EEE001', 1, 'Professor & Mentor'),
  (2, 3, 'EEE002', 1, 'Associate Professor'),
  (3, 4, 'EEE003', 1, 'Assistant Professor'),
  (4, 5, 'EEE004', 1, 'Assistant Professor');

-- -------------------------------------------------------------------- students
INSERT INTO students (id, user_id, roll_number, register_number, class_id, department_id, academic_year_id, admission_year) VALUES
  (1, 6,  '22EEEA001', '717825E111', 1, 1, 1, 2025),
  (2, 7,  '22EEEA002', '717825E125', 1, 1, 1, 2025),
  (3, 8,  '22EEEA003', '717825E143', 1, 1, 1, 2025),
  (4, 9,  '22EEEA004', '717825E147', 1, 1, 1, 2025),
  (5, 10, '22EEEA005', '717825E150', 1, 1, 1, 2025);

-- ------------------------------------------------- faculty teaching assignments
INSERT INTO faculty_subjects (faculty_id, subject_id, class_id, academic_year_id) VALUES
  (4, 1, 1, 1),   -- Prof. Anitha Ravi  -> Digital Electronics,  EEE II A
  (4, 2, 1, 1),   -- Prof. Anitha Ravi  -> Electrical Machines,  EEE II A
  (4, 3, 1, 1),   -- Prof. Anitha Ravi  -> Signals and Systems,  EEE II A
  (1, 4, 1, 1),   -- Dr. Manonmani N    -> Embedded Systems,     EEE II A
  (2, 5, 1, 1),   -- Prof. Rajeshwari K -> Engineering Maths III,EEE II A
  (3, 6, 1, 1);   -- Dr. Senthil Kumar  -> Electronic Devices,   EEE II A

-- ------------------------------------------------------------- system settings
INSERT INTO system_settings (setting_key, setting_value, description) VALUES
  ('attendance_safe_threshold', '75',
   'Attendance percentage at or above which a student is SAFE'),
  ('attendance_warning_threshold', '65',
   'Attendance percentage at or above which a student is WARNING (below is CRITICAL)'),
  ('attendance_excused_ignored', 'true',
   'When true, excused periods are excluded from the attendance denominator'),
  ('attendance_late_counts_present', 'true',
   'When true, a ''late'' record counts as attended'),
  ('institution_name', 'Smart Campus Institute of Technology', 'Institution display name');

-- ----------------------------------------------------------------- assignments
INSERT INTO assignments (subject_id, class_id, faculty_id, title, description, due_date) VALUES
  (1, 1, 4, 'Design a 4-bit synchronous counter',
   'Draw the state diagram, derive excitation tables and simulate the counter.',
   DATE_ADD(CURDATE(), INTERVAL 5 DAY)),
  (2, 1, 4, 'DC motor speed control assignment',
   'Solve the numerical set on armature and field control.',
   DATE_ADD(CURDATE(), INTERVAL 2 DAY)),
  (5, 1, 2, 'Vector calculus tutorial sheet',
   'Attempt all questions in tutorial sheet 4.',
   DATE_ADD(CURDATE(), INTERVAL 1 DAY));

-- ------------------------------------------------------ curriculum activities
INSERT INTO curriculum_activities (subject_id, class_id, faculty_id, title, description, activity_type, activity_date) VALUES
  (1, 1, 4, 'Logic gates laboratory session',
   'Hands-on verification of basic and universal logic gates.', 'laboratory',
   DATE_SUB(CURDATE(), INTERVAL 8 DAY)),
  (4, 1, 1, 'Seminar on embedded IoT platforms',
   'Guest seminar covering ESP32 and industrial IoT use cases.', 'seminar',
   DATE_SUB(CURDATE(), INTERVAL 5 DAY)),
  (5, 1, 2, 'Internal assessment I',
   'First internal assessment covering units I and II.', 'assessment',
   DATE_SUB(CURDATE(), INTERVAL 2 DAY));

-- ----------------------------------------------------------- academic updates
INSERT INTO academic_updates (title, content, created_by, target_class_id, target_department_id, expires_at, priority) VALUES
  ('Internal Assessment II schedule published',
   'Internal Assessment II for semester 3 begins next Monday. Students must carry their ID cards.',
   1, 1, 1, DATE_ADD(NOW(), INTERVAL 20 DAY), 'high'),
  ('VIGYAN ''26 Project Expo registration open',
   'Registration for the VIGYAN ''26 Project Expo is now open for all departments.',
   1, NULL, NULL, DATE_ADD(NOW(), INTERVAL 30 DAY), 'high');

-- --------------------------------------------------------------- notifications
INSERT INTO notifications (user_id, title, message, notification_type, is_read) VALUES
  (6, 'Welcome to Smart Curriculum',
   'Your attendance, assignments, activities and academic updates are now in one place.',
   'system', 0),
  (5, 'Classes assigned',
   'You have been assigned three subjects for EEE II A this semester.', 'system', 0);

-- =============================================================================
--  Demo accounts (development password: Demo@123 — change before production)
--    Admin   : admin@smartcampus.local
--    Faculty : faculty@smartcampus.local
--    Student : student@smartcampus.local
-- =============================================================================
