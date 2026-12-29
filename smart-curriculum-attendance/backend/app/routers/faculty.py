"""Faculty-facing routes: assigned classes/subjects, dashboard, class rosters."""
from datetime import date, timedelta
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies.auth import get_current_faculty
from app.models import (
    Assignment,
    AttendanceSession,
    CurriculumActivity,
    Faculty,
    FacultySubject,
    Notification,
    SchoolClass,
    Student,
    Subject,
    User,
)
from app.schemas import (
    ClassOut,
    FacultyAssignmentOut,
    StudentOut,
    SubjectOut,
)
from app.services import attendance_service as attendance
from app.utils.serializers import (
    serialize_activity,
    serialize_assignment,
    serialize_class,
    serialize_session,
    serialize_student,
    serialize_subject,
)

router = APIRouter(prefix="/api/faculty", tags=["Faculty"])


@router.get("/classes", response_model=List[ClassOut], summary="Classes assigned to me")
def my_classes(
    faculty: Faculty = Depends(get_current_faculty), db: Session = Depends(get_db)
):
    class_ids = attendance.faculty_class_ids(db, faculty.id)
    if not class_ids:
        return []
    classes = db.query(SchoolClass).filter(SchoolClass.id.in_(class_ids)).all()
    counts = dict(
        db.query(Student.class_id, func.count(Student.id))
        .filter(Student.class_id.in_(class_ids))
        .group_by(Student.class_id)
        .all()
    )
    return [serialize_class(db, c, int(counts.get(c.id, 0))) for c in classes]


@router.get("/subjects", response_model=List[SubjectOut], summary="Subjects assigned to me")
def my_subjects(
    faculty: Faculty = Depends(get_current_faculty), db: Session = Depends(get_db)
):
    subject_ids = attendance.faculty_subject_ids(db, faculty.id)
    if not subject_ids:
        return []
    subjects = db.query(Subject).filter(Subject.id.in_(subject_ids)).all()
    return [serialize_subject(db, s) for s in subjects]


@router.get(
    "/assignments-map",
    response_model=List[FacultyAssignmentOut],
    summary="My subject↔class teaching assignments",
)
def my_teaching_assignments(
    faculty: Faculty = Depends(get_current_faculty), db: Session = Depends(get_db)
):
    rows = (
        db.query(FacultySubject, Subject, SchoolClass)
        .join(Subject, Subject.id == FacultySubject.subject_id)
        .join(SchoolClass, SchoolClass.id == FacultySubject.class_id)
        .filter(FacultySubject.faculty_id == faculty.id)
        .order_by(SchoolClass.class_name, Subject.subject_name)
        .all()
    )
    return [
        {
            "id": link.id,
            "faculty_id": link.faculty_id,
            "subject_id": link.subject_id,
            "class_id": link.class_id,
            "academic_year_id": link.academic_year_id,
            "subject_name": subject.subject_name,
            "subject_code": subject.subject_code,
            "class_name": school_class.class_name,
        }
        for link, subject, school_class in rows
    ]


@router.get(
    "/classes/{class_id}/students",
    response_model=List[StudentOut],
    summary="Roster of one of my classes",
)
def class_students(
    class_id: int,
    search: Optional[str] = Query(None, description="Match name or roll number"),
    faculty: Faculty = Depends(get_current_faculty),
    db: Session = Depends(get_db),
):
    if class_id not in attendance.faculty_class_ids(db, faculty.id):
        raise HTTPException(
            status_code=403, detail="You are not assigned to this class."
        )
    query = (
        db.query(Student, User)
        .join(User, User.id == Student.user_id)
        .filter(Student.class_id == class_id)
    )
    if search:
        term = f"%{search.strip()}%"
        query = query.filter(
            (User.full_name.ilike(term)) | (Student.roll_number.ilike(term))
        )
    rows = query.order_by(Student.roll_number).all()
    return [serialize_student(db, student, user) for student, user in rows]


@router.get("/dashboard", summary="Aggregated data for the faculty dashboard")
def dashboard(
    faculty: Faculty = Depends(get_current_faculty), db: Session = Depends(get_db)
):
    rules = attendance.get_attendance_rules_safe(db)
    class_ids = attendance.faculty_class_ids(db, faculty.id)
    subject_ids = attendance.faculty_subject_ids(db, faculty.id)
    today = date.today()

    total_students = (
        int(
            db.query(func.count(Student.id))
            .filter(Student.class_id.in_(class_ids))
            .scalar()
            or 0
        )
        if class_ids
        else 0
    )

    todays_sessions = (
        db.query(AttendanceSession)
        .filter(
            AttendanceSession.faculty_id == faculty.id,
            AttendanceSession.session_date == today,
        )
        .order_by(AttendanceSession.start_time)
        .all()
    )

    recent_sessions = (
        db.query(AttendanceSession)
        .filter(AttendanceSession.faculty_id == faculty.id)
        .order_by(
            AttendanceSession.session_date.desc(), AttendanceSession.start_time.desc()
        )
        .limit(6)
        .all()
    )

    tally = attendance.scope_percentage(db, class_ids=class_ids, rules=rules)

    upcoming_assignments = [
        serialize_assignment(db, a)
        for a in db.query(Assignment)
        .filter(Assignment.faculty_id == faculty.id, Assignment.due_date >= today)
        .order_by(Assignment.due_date.asc())
        .limit(5)
        .all()
    ]

    recent_activities = [
        serialize_activity(db, item)
        for item in db.query(CurriculumActivity)
        .filter(CurriculumActivity.faculty_id == faculty.id)
        .order_by(CurriculumActivity.activity_date.desc())
        .limit(5)
        .all()
    ]

    unread = (
        db.query(Notification)
        .filter(Notification.user_id == faculty.user_id, Notification.is_read.is_(False))
        .count()
    )

    # Attendance trend over the last 6 weeks for the faculty's classes.
    trend = []
    for week_index in range(5, -1, -1):
        end = today - timedelta(days=7 * week_index)
        start = end - timedelta(days=6)
        session_count = attendance.count_sessions(
            db, faculty_id=faculty.id, from_date=start, to_date=end
        )
        trend.append(
            {
                "label": end.strftime("%d %b"),
                "sessions": session_count,
                "percentage": _period_percentage(db, faculty.id, start, end, rules),
            }
        )

    return {
        "counts": {
            "classes": len(class_ids),
            "subjects": len(subject_ids),
            "students": total_students,
            "todays_sessions": len(todays_sessions),
            "unread_notifications": unread,
            "attendance_percentage": tally.percentage,
        },
        "todays_sessions": [
            serialize_session(db, session) for session in todays_sessions
        ],
        "recent_sessions": [serialize_session(db, session) for session in recent_sessions],
        "upcoming_assignments": upcoming_assignments,
        "recent_activities": recent_activities,
        "attendance_trend": trend,
        "thresholds": rules,
    }


def _period_percentage(db: Session, faculty_id: int, start: date, end: date, rules) -> float:
    """Attendance percentage for one faculty's sessions inside a date window."""
    from sqlalchemy import case

    from app.models import AttendanceRecord, AttendanceStatus

    row = (
        db.query(
            func.count(AttendanceRecord.id).label("total"),
            func.sum(case((AttendanceRecord.status == AttendanceStatus.present, 1), else_=0)).label("present"),
            func.sum(case((AttendanceRecord.status == AttendanceStatus.late, 1), else_=0)).label("late"),
            func.sum(case((AttendanceRecord.status == AttendanceStatus.excused, 1), else_=0)).label("excused"),
        )
        .select_from(AttendanceRecord)
        .join(AttendanceSession, AttendanceSession.id == AttendanceRecord.session_id)
        .filter(
            AttendanceSession.faculty_id == faculty_id,
            AttendanceSession.session_date >= start,
            AttendanceSession.session_date <= end,
        )
        .one()
    )
    total = int(row.total or 0)
    excused = int(row.excused or 0)
    denominator = total - excused if rules.get("excused_ignored", True) else total
    if denominator <= 0:
        return 0.0
    attended = int(row.present or 0) + (
        int(row.late or 0) if rules.get("late_counts_present", True) else 0
    )
    return round(attended / denominator * 100, 2)
