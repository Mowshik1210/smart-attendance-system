"""Seed the database with realistic demo data for the VIGYAN '26 demonstration.

Usage:  python -m scripts.seed_data [--reset]

--reset drops every application table first, giving a clean demo database.

DEVELOPMENT ONLY: the demo password below is intentionally obvious and must be
changed before any production deployment.
"""
import argparse
import random
import sys
from datetime import date, datetime, time, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sqlalchemy.orm import Session  # noqa: E402

from app.database import Base, SessionLocal, engine  # noqa: E402
from app.models import (  # noqa: E402
    AcademicUpdate,
    AcademicYear,
    ActivityType,
    Assignment,
    AttendanceRecord,
    AttendanceSession,
    AttendanceStatus,
    CurriculumActivity,
    CurriculumActivity as Activity,
    Department,
    Faculty,
    FacultySubject,
    Notification,
    NotificationType,
    Priority,
    SchoolClass,
    Student,
    Subject,
    User,
    UserRole,
)
from app.services.settings_service import ensure_defaults  # noqa: E402
from app.utils.security import hash_password  # noqa: E402

DEMO_PASSWORD = "Demo@123"  # noqa: S105 - development-only credential

random.seed(20260816)  # deterministic demo data

STUDENT_NAMES = [
    "Bhuvaneswari L", "Hariharan C", "Pradeepa S", "Rakesh R", "Sanjay S",
    "Aarthi M", "Balaji K", "Charumathi P", "Dharani V", "Elangovan T",
    "Gayathri R", "Harish Kumar S", "Indhumathi A", "Jeevanandham P", "Kavipriya N",
    "Lokesh Raj B", "Meenakshi S", "Naveen Kumar R", "Oviya D", "Prasanth V",
    "Ramya Devi K", "Sathish Kumar M", "Tamilselvi J", "Udhaya Surya G", "Vaishnavi P",
    "Yuvaraj S", "Aravind N", "Divya Bharathi R", "Karthikeyan M", "Nandhini S",
]

SUBJECTS = [
    ("EE23301", "Digital Electronics", 4),
    ("EE23302", "Electrical Machines", 4),
    ("EE23303", "Signals and Systems", 3),
    ("EE23304", "Embedded Systems", 3),
    ("MA23301", "Engineering Mathematics III", 4),
    ("EC23301", "Electronic Devices", 3),
]

FACULTY_MEMBERS = [
    ("Dr. Manonmani N", "EEE001", "Professor & Mentor", "manonmani@smartcampus.local"),
    ("Prof. Rajeshwari K", "EEE002", "Associate Professor", "rajeshwari@smartcampus.local"),
    ("Dr. Senthil Kumar V", "EEE003", "Assistant Professor", "senthil@smartcampus.local"),
]

PERIODS = [
    (time(9, 0), time(9, 50)),
    (time(9, 50), time(10, 40)),
    (time(11, 0), time(11, 50)),
    (time(11, 50), time(12, 40)),
    (time(13, 30), time(14, 20)),
]

TOPICS = {
    "EE23301": ["Number systems", "Logic gates", "Karnaugh maps", "Flip-flops",
                "Counters", "Shift registers", "Combinational circuits", "Sequential logic"],
    "EE23302": ["DC generators", "DC motors", "Transformers", "Induction motors",
                "Synchronous machines", "Speed control", "Losses and efficiency", "Testing"],
    "EE23303": ["Signal classification", "Fourier series", "Fourier transform",
                "Laplace transform", "Z transform", "LTI systems", "Convolution", "Sampling"],
    "EE23304": ["8051 architecture", "Addressing modes", "Timers", "Interrupts",
                "Serial communication", "ARM basics", "RTOS concepts", "Interfacing"],
    "MA23301": ["Partial derivatives", "Vector calculus", "Complex integration",
                "Laplace transforms", "Fourier series", "PDE basics", "Boundary problems", "Revision"],
    "EC23301": ["Semiconductor physics", "PN junction", "Diode circuits", "BJT basics",
                "FET characteristics", "Amplifiers", "Rectifiers", "Zener regulators"],
}


def reset_database() -> None:
    print("Dropping existing tables ...")
    Base.metadata.drop_all(bind=engine)
    print("Tables dropped.")


def create_user(
    db: Session, *, username: str, email: str, full_name: str, role: UserRole, phone: str
) -> User:
    user = User(
        username=username,
        email=email,
        password_hash=hash_password(DEMO_PASSWORD),
        role=role,
        full_name=full_name,
        phone=phone,
        is_active=True,
    )
    db.add(user)
    db.flush()
    return user


def seed(db: Session) -> None:
    if db.query(User).count() > 0:
        print("Database already contains data. Run with --reset to rebuild the demo.")
        return

    # ------------------------------------------------------------ departments
    eee = Department(name="Electrical and Electronics Engineering", code="EEE",
                     description="Department of EEE")
    cse = Department(name="Computer Science and Engineering", code="CSE",
                     description="Department of CSE")
    mech = Department(name="Mechanical Engineering", code="MECH",
                      description="Department of Mechanical Engineering")
    db.add_all([eee, cse, mech])
    db.flush()

    # --------------------------------------------------------- academic years
    current_year = AcademicYear(
        name="2025-2026", start_date=date(2025, 7, 1), end_date=date(2026, 4, 30), is_current=True
    )
    previous_year = AcademicYear(
        name="2024-2025", start_date=date(2024, 7, 1), end_date=date(2025, 4, 30), is_current=False
    )
    db.add_all([current_year, previous_year])
    db.flush()

    # ----------------------------------------------------------------- classes
    eee_2a = SchoolClass(department_id=eee.id, academic_year_id=current_year.id,
                         year="II", section="A", semester=3, class_name="EEE II A")
    eee_2b = SchoolClass(department_id=eee.id, academic_year_id=current_year.id,
                         year="II", section="B", semester=3, class_name="EEE II B")
    cse_2a = SchoolClass(department_id=cse.id, academic_year_id=current_year.id,
                         year="II", section="A", semester=3, class_name="CSE II A")
    db.add_all([eee_2a, eee_2b, cse_2a])
    db.flush()

    # ---------------------------------------------------------------- subjects
    subjects = []
    for code, name, credits in SUBJECTS:
        subject = Subject(
            subject_code=code, subject_name=name, credits=credits, semester=3,
            department_id=(cse.id if code.startswith("MA") else eee.id), is_active=True,
        )
        db.add(subject)
        subjects.append(subject)
    db.flush()

    # ------------------------------------------------------------------- admin
    admin_user = create_user(
        db, username="admin", email="admin@smartcampus.local",
        full_name="System Administrator", role=UserRole.admin, phone="9840000001",
    )

    # ----------------------------------------------------------------- faculty
    faculty_records = []
    for index, (name, employee_id, designation, email) in enumerate(FACULTY_MEMBERS):
        account = create_user(
            db, username=employee_id.lower(), email=email, full_name=name,
            role=UserRole.faculty, phone=f"98400100{index:02d}",
        )
        record = Faculty(
            user_id=account.id, employee_id=employee_id, department_id=eee.id,
            designation=designation,
        )
        db.add(record)
        faculty_records.append(record)
    db.flush()

    # Primary demo faculty account (documented in the README).
    demo_faculty_user = create_user(
        db, username="faculty", email="faculty@smartcampus.local",
        full_name="Prof. Anitha Ravi", role=UserRole.faculty, phone="9840010099",
    )
    demo_faculty = Faculty(
        user_id=demo_faculty_user.id, employee_id="EEE004",
        department_id=eee.id, designation="Assistant Professor",
    )
    db.add(demo_faculty)
    db.flush()
    faculty_records.append(demo_faculty)

    # ------------------------------------------- faculty ↔ subject ↔ class map
    # The demo faculty teaches the first three subjects of EEE II A so the whole
    # demo flow can be performed with one login.
    assignments_map = [
        (demo_faculty, subjects[0], eee_2a),
        (demo_faculty, subjects[1], eee_2a),
        (demo_faculty, subjects[2], eee_2a),
        (faculty_records[0], subjects[3], eee_2a),
        (faculty_records[1], subjects[4], eee_2a),
        (faculty_records[2], subjects[5], eee_2a),
        (faculty_records[0], subjects[0], eee_2b),
        (faculty_records[1], subjects[1], eee_2b),
    ]
    for faculty, subject, school_class in assignments_map:
        db.add(
            FacultySubject(
                faculty_id=faculty.id, subject_id=subject.id,
                class_id=school_class.id, academic_year_id=current_year.id,
            )
        )
    db.flush()

    # ---------------------------------------------------------------- students
    students = []
    team_registers = {
        "Bhuvaneswari L": "717825E111", "Hariharan C": "717825E125",
        "Pradeepa S": "717825E143", "Rakesh R": "717825E147", "Sanjay S": "717825E150",
    }
    for index, name in enumerate(STUDENT_NAMES, start=1):
        roll_number = f"22EEEA{index:03d}"
        register_number = team_registers.get(name, f"7178250E{200 + index}")
        email = (
            "student@smartcampus.local" if index == 1
            else f"{roll_number.lower()}@smartcampus.local"
        )
        username = "student" if index == 1 else roll_number.lower()
        account = create_user(
            db, username=username, email=email, full_name=name,
            role=UserRole.student, phone=f"90000{index:05d}",
        )
        student = Student(
            user_id=account.id, roll_number=roll_number, register_number=register_number,
            class_id=eee_2a.id, department_id=eee.id,
            academic_year_id=current_year.id, admission_year=2025,
        )
        db.add(student)
        students.append(student)

    # A few students in EEE II B so admin analytics has more than one class.
    for index, name in enumerate(["Ajay Kumar P", "Divya S", "Manoj R", "Swetha K"], start=1):
        roll_number = f"22EEEB{index:03d}"
        account = create_user(
            db, username=roll_number.lower(), email=f"{roll_number.lower()}@smartcampus.local",
            full_name=name, role=UserRole.student, phone=f"91000{index:05d}",
        )
        db.add(
            Student(
                user_id=account.id, roll_number=roll_number,
                register_number=f"7178250F{300 + index}", class_id=eee_2b.id,
                department_id=eee.id, academic_year_id=current_year.id, admission_year=2025,
            )
        )
    db.flush()

    # ------------------------------------------------- attendance (6 weeks)
    today = date.today()
    start_day = today - timedelta(days=42)

    # Each student gets a target attendance %, which drives a realistic spread of
    # SAFE / WARNING / CRITICAL statuses in the demo.
    # present probability is derived so the final percentage lands near the target,
    # allowing for the ~6% late (counts as attended) and ~3% excused (ignored) rates.
    def present_probability(target: float) -> float:
        return max(0.05, min(0.97, target * 0.97 - 0.06))

    target_attendance = {}
    for position, student in enumerate(students):
        if position == 0:
            target = 0.88                              # demo student — comfortably safe
        elif position < 4:
            target = random.uniform(0.90, 0.96)        # excellent
        elif position < len(students) - 8:
            target = random.uniform(0.78, 0.92)        # healthy majority
        elif position < len(students) - 3:
            target = random.uniform(0.66, 0.73)        # warning band
        else:
            target = random.uniform(0.52, 0.63)        # critical band
        target_attendance[student.id] = target
    reliability = {
        student_id: present_probability(target)
        for student_id, target in target_attendance.items()
    }

    subject_faculty = {}
    for faculty, subject, school_class in assignments_map:
        if school_class.id == eee_2a.id:
            subject_faculty[subject.id] = faculty.id

    session_count, record_count = 0, 0
    day = start_day
    while day <= today:
        if day.weekday() < 5:  # Monday–Friday
            # Two or three periods a day, rotating through subjects.
            todays_subjects = random.sample(subjects, k=random.choice([2, 3]))
            for period_index, subject in enumerate(todays_subjects):
                start_time, end_time = PERIODS[period_index]
                topic_pool = TOPICS[subject.subject_code]
                session = AttendanceSession(
                    subject_id=subject.id,
                    class_id=eee_2a.id,
                    faculty_id=subject_faculty[subject.id],
                    session_date=day,
                    start_time=start_time,
                    end_time=end_time,
                    topic=topic_pool[session_count % len(topic_pool)],
                )
                db.add(session)
                db.flush()
                session_count += 1

                for student in students:
                    roll = random.random()
                    threshold = reliability[student.id]
                    if roll < threshold:
                        status = AttendanceStatus.present
                    elif roll < threshold + 0.06:
                        status = AttendanceStatus.late
                    elif roll < threshold + 0.09:
                        status = AttendanceStatus.excused
                    else:
                        status = AttendanceStatus.absent
                    db.add(
                        AttendanceRecord(
                            session_id=session.id, student_id=student.id,
                            status=status, marked_by=None,
                        )
                    )
                    record_count += 1
        day += timedelta(days=1)
    db.flush()

    # -------------------------------------------------------------- assignments
    assignment_specs = [
        (subjects[0], demo_faculty, "Design a 4-bit synchronous counter",
         "Draw the state diagram, derive excitation tables and simulate the counter. "
         "Submit a hand-written report with simulation screenshots.", 5),
        (subjects[1], demo_faculty, "DC motor speed control assignment",
         "Solve the numerical set on armature and field control. Include neat characteristic curves.", 2),
        (subjects[2], demo_faculty, "Fourier transform problem set",
         "Complete problems 1–12 from unit III and verify three results using MATLAB/Octave.", -3),
        (subjects[3], faculty_records[0], "8051 interfacing mini task",
         "Write assembly to interface a 7-segment display and document the circuit.", 9),
        (subjects[4], faculty_records[1], "Vector calculus tutorial sheet",
         "Attempt all questions in tutorial sheet 4 and submit before the internal test.", 1),
        (subjects[5], faculty_records[2], "Diode application study",
         "Prepare a short report comparing half-wave, full-wave and bridge rectifiers.", 14),
    ]
    for subject, faculty, title, description, offset in assignment_specs:
        db.add(
            Assignment(
                subject_id=subject.id, class_id=eee_2a.id, faculty_id=faculty.id,
                title=title, description=description, due_date=today + timedelta(days=offset),
            )
        )

    # --------------------------------------------------------------- activities
    activity_specs = [
        (subjects[0], demo_faculty, "Logic gates laboratory session", ActivityType.laboratory,
         "Hands-on verification of basic and universal logic gates on breadboards.", -8),
        (subjects[3], faculty_records[0], "Seminar on embedded IoT platforms", ActivityType.seminar,
         "Guest seminar covering ESP32 and industrial IoT use cases.", -5),
        (subjects[4], faculty_records[1], "Internal assessment I", ActivityType.assessment,
         "First internal assessment covering units I and II.", -2),
        (subjects[1], demo_faculty, "Electrical machines workshop", ActivityType.workshop,
         "Dismantling and assembling a DC machine with maintenance practices.", 3),
        (subjects[2], demo_faculty, "Signal processing mini project review", ActivityType.project,
         "First review of the audio filtering mini project.", 7),
        (subjects[5], faculty_records[2], "Industrial visit briefing", ActivityType.event,
         "Briefing session ahead of the substation industrial visit.", 11),
    ]
    for subject, faculty, title, activity_type, description, offset in activity_specs:
        db.add(
            Activity(
                subject_id=subject.id, class_id=eee_2a.id, faculty_id=faculty.id,
                title=title, description=description, activity_type=activity_type,
                activity_date=today + timedelta(days=offset),
            )
        )

    # ----------------------------------------------------------------- updates
    update_specs = [
        ("Internal Assessment II schedule published",
         "Internal Assessment II for semester 3 begins next Monday. The detailed timetable is on "
         "the department notice board. Students must carry their ID cards.",
         Priority.high, eee_2a.id, 20),
        ("Digital Electronics lab rescheduled",
         "Thursday's Digital Electronics laboratory session is moved to Friday 2:00 PM in Lab 2 "
         "due to a maintenance activity.",
         Priority.normal, eee_2a.id, 7),
        ("Attendance shortage counselling",
         "Students with attendance below 75% must meet their mentor this week along with their "
         "parents. Condonation requests close at the end of the month.",
         Priority.urgent, eee_2a.id, 10),
        ("VIGYAN '26 Project Expo registration open",
         "Registration for the VIGYAN '26 Project Expo is now open for all departments. "
         "Teams of up to five members may register with their mentor's approval.",
         Priority.high, None, 30),
        ("Holiday notice",
         "The institution will remain closed next Friday on account of a local festival.",
         Priority.low, None, 14),
    ]
    for title, content, priority, class_id, expiry_days in update_specs:
        db.add(
            AcademicUpdate(
                title=title, content=content, created_by=admin_user.id,
                target_class_id=class_id,
                target_department_id=eee.id if class_id else None,
                expires_at=datetime.now() + timedelta(days=expiry_days),
                priority=priority,
            )
        )
    db.flush()

    # ------------------------------------------------------------ notifications
    for student in students[:len(students)]:
        db.add(
            Notification(
                user_id=student.user_id,
                title="Welcome to Smart Curriculum",
                message=(
                    "Your attendance, assignments, activities and academic updates are now "
                    "available in one place."
                ),
                notification_type=NotificationType.system,
                is_read=False,
            )
        )
    db.add(
        Notification(
            user_id=demo_faculty_user.id,
            title="Classes assigned",
            message="You have been assigned three subjects for EEE II A this semester.",
            notification_type=NotificationType.system,
        )
    )
    db.add(
        Notification(
            user_id=admin_user.id,
            title="Demo data loaded",
            message="Institution demo data has been initialised successfully.",
            notification_type=NotificationType.system,
        )
    )

    ensure_defaults(db)
    db.commit()

    print("\nDemo data created successfully")
    print("-" * 52)
    print(f"Departments        : {db.query(Department).count()}")
    print(f"Classes            : {db.query(SchoolClass).count()}")
    print(f"Subjects           : {db.query(Subject).count()}")
    print(f"Faculty            : {db.query(Faculty).count()}")
    print(f"Students           : {db.query(Student).count()}")
    print(f"Attendance sessions: {session_count}")
    print(f"Attendance records : {record_count}")
    print(f"Assignments        : {db.query(Assignment).count()}")
    print(f"Activities         : {db.query(CurriculumActivity).count()}")
    print(f"Academic updates   : {db.query(AcademicUpdate).count()}")
    print(f"Notifications      : {db.query(Notification).count()}")
    print("-" * 52)
    print("Demo accounts (development password shown below — change for production):")
    print(f"  Admin   : admin@smartcampus.local   / {DEMO_PASSWORD}")
    print(f"  Faculty : faculty@smartcampus.local / {DEMO_PASSWORD}")
    print(f"  Student : student@smartcampus.local / {DEMO_PASSWORD}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Seed demo data")
    parser.add_argument("--reset", action="store_true", help="Drop all tables first")
    args = parser.parse_args()

    if args.reset:
        reset_database()

    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed(db)
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


if __name__ == "__main__":
    main()
