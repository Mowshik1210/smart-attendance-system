"""Student-facing routes — every endpoint is scoped to the signed-in student."""
from datetime import date, datetime, timedelta
from typing import List, Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies.auth import get_current_student
from app.models import (
    AcademicUpdate,
    Assignment,
    AttendanceRecord,
    AttendanceSession,
    CurriculumActivity,
    Faculty,
    Notification,
    Student,
    Subject,
    User,
)
from app.schemas import (
    ActivityOut,
    AssignmentOut,
    AttendanceHistoryItem,
    AttendanceOverview,
    NotificationOut,
    StudentOut,
    UpdateOut,
)
from app.services import attendance_service as attendance
from app.utils.serializers import (
    serialize_activity,
    serialize_assignment,
    serialize_student,
    serialize_update,
)

router = APIRouter(prefix="/api/students", tags=["Student"])


def _visible_updates_query(db: Session, student: Student):
    now = datetime.now()
    return (
        db.query(AcademicUpdate)
        .filter(
            or_(
                AcademicUpdate.target_class_id == student.class_id,
                AcademicUpdate.target_class_id.is_(None),
            ),
            or_(
                AcademicUpdate.target_department_id == student.department_id,
                AcademicUpdate.target_department_id.is_(None),
            ),
            or_(AcademicUpdate.expires_at.is_(None), AcademicUpdate.expires_at >= now),
        )
        .order_by(AcademicUpdate.published_at.desc())
    )


@router.get("/me", response_model=StudentOut, summary="Own student profile")
def my_profile(student: Student = Depends(get_current_student), db: Session = Depends(get_db)):
    return serialize_student(db, student)


@router.get(
    "/me/attendance",
    response_model=AttendanceOverview,
    summary="Own overall + subject-wise attendance with SAFE/WARNING/CRITICAL status",
)
def my_attendance(
    from_date: Optional[date] = None,
    to_date: Optional[date] = None,
    student: Student = Depends(get_current_student),
    db: Session = Depends(get_db),
):
    rules = attendance.get_attendance_rules_safe(db)
    overall = attendance.student_overall(
        db, student.id, from_date=from_date, to_date=to_date, rules=rules
    )
    subjects = attendance.student_by_subject(
        db, student.id, from_date=from_date, to_date=to_date, rules=rules
    )
    return {
        "total": overall.applicable,
        "present": overall.present,
        "absent": overall.absent,
        "late": overall.late,
        "excused": overall.excused,
        "percentage": overall.percentage,
        "status": attendance.classify(overall.percentage, rules, overall.applicable > 0),
        "subjects": subjects,
        "thresholds": rules,
    }


@router.get(
    "/me/attendance/history",
    response_model=List[AttendanceHistoryItem],
    summary="Own period-by-period attendance history",
)
def my_attendance_history(
    subject_id: Optional[int] = None,
    limit: int = Query(100, ge=1, le=500),
    student: Student = Depends(get_current_student),
    db: Session = Depends(get_db),
):
    query = (
        db.query(AttendanceRecord, AttendanceSession, Subject, User.full_name)
        .join(AttendanceSession, AttendanceSession.id == AttendanceRecord.session_id)
        .join(Subject, Subject.id == AttendanceSession.subject_id)
        .join(Faculty, Faculty.id == AttendanceSession.faculty_id)
        .join(User, User.id == Faculty.user_id)
        .filter(AttendanceRecord.student_id == student.id)
    )
    if subject_id:
        query = query.filter(AttendanceSession.subject_id == subject_id)

    rows = (
        query.order_by(
            AttendanceSession.session_date.desc(), AttendanceSession.start_time.desc()
        )
        .limit(limit)
        .all()
    )
    return [
        {
            "session_id": session.id,
            "session_date": session.session_date,
            "start_time": session.start_time,
            "end_time": session.end_time,
            "subject_id": subject.id,
            "subject_code": subject.subject_code,
            "subject_name": subject.subject_name,
            "topic": session.topic,
            "status": record.status,
            "faculty_name": faculty_name,
        }
        for record, session, subject, faculty_name in rows
    ]


@router.get("/me/assignments", response_model=List[AssignmentOut], summary="Own assignments")
def my_assignments(
    status_filter: Optional[str] = Query(
        None, description="upcoming | due_soon | overdue"
    ),
    subject_id: Optional[int] = None,
    search: Optional[str] = None,
    student: Student = Depends(get_current_student),
    db: Session = Depends(get_db),
):
    if student.class_id is None:
        return []
    query = db.query(Assignment).filter(Assignment.class_id == student.class_id)
    if subject_id:
        query = query.filter(Assignment.subject_id == subject_id)
    if search:
        query = query.filter(Assignment.title.ilike(f"%{search.strip()}%"))

    items = [
        serialize_assignment(db, a)
        for a in query.order_by(Assignment.due_date.asc()).all()
    ]
    if status_filter:
        items = [item for item in items if item["status"] == status_filter]
    return items


@router.get("/me/activities", response_model=List[ActivityOut], summary="Own curriculum activities")
def my_activities(
    activity_type: Optional[str] = None,
    subject_id: Optional[int] = None,
    search: Optional[str] = None,
    student: Student = Depends(get_current_student),
    db: Session = Depends(get_db),
):
    if student.class_id is None:
        return []
    query = db.query(CurriculumActivity).filter(
        CurriculumActivity.class_id == student.class_id
    )
    if activity_type:
        query = query.filter(CurriculumActivity.activity_type == activity_type)
    if subject_id:
        query = query.filter(CurriculumActivity.subject_id == subject_id)
    if search:
        query = query.filter(CurriculumActivity.title.ilike(f"%{search.strip()}%"))
    return [
        serialize_activity(db, item)
        for item in query.order_by(CurriculumActivity.activity_date.desc()).all()
    ]


@router.get("/me/updates", response_model=List[UpdateOut], summary="Academic updates for the student")
def my_updates(
    priority: Optional[str] = None,
    search: Optional[str] = None,
    student: Student = Depends(get_current_student),
    db: Session = Depends(get_db),
):
    query = _visible_updates_query(db, student)
    if priority:
        query = query.filter(AcademicUpdate.priority == priority)
    if search:
        query = query.filter(AcademicUpdate.title.ilike(f"%{search.strip()}%"))
    return [serialize_update(db, item) for item in query.all()]


@router.get(
    "/me/notifications",
    response_model=List[NotificationOut],
    summary="Own in-app notifications",
)
def my_notifications(
    unread_only: bool = False,
    limit: int = Query(50, ge=1, le=200),
    student: Student = Depends(get_current_student),
    db: Session = Depends(get_db),
):
    query = db.query(Notification).filter(Notification.user_id == student.user_id)
    if unread_only:
        query = query.filter(Notification.is_read.is_(False))
    return query.order_by(Notification.created_at.desc()).limit(limit).all()


@router.get("/me/dashboard", summary="Aggregated data for the student dashboard")
def my_dashboard(
    student: Student = Depends(get_current_student), db: Session = Depends(get_db)
):
    """Every number below is computed live from the database."""
    rules = attendance.get_attendance_rules_safe(db)
    overall = attendance.student_overall(db, student.id, rules=rules)
    subjects = attendance.student_by_subject(db, student.id, rules=rules)

    today = date.today()
    assignments = (
        [
            serialize_assignment(db, a)
            for a in db.query(Assignment)
            .filter(Assignment.class_id == student.class_id)
            .order_by(Assignment.due_date.asc())
            .all()
        ]
        if student.class_id
        else []
    )
    upcoming_assignments = [a for a in assignments if a["due_date"] >= today][:5]

    activities = (
        [
            serialize_activity(db, item)
            for item in db.query(CurriculumActivity)
            .filter(CurriculumActivity.class_id == student.class_id)
            .order_by(CurriculumActivity.activity_date.desc())
            .limit(5)
            .all()
        ]
        if student.class_id
        else []
    )

    updates = [serialize_update(db, u) for u in _visible_updates_query(db, student).limit(5).all()]

    recent_attendance = my_attendance_history(subject_id=None, limit=8, student=student, db=db)

    unread = (
        db.query(Notification)
        .filter(Notification.user_id == student.user_id, Notification.is_read.is_(False))
        .count()
    )

    week_ago = today - timedelta(days=7)
    weekly = attendance.student_overall(db, student.id, from_date=week_ago, rules=rules)

    return {
        "profile": serialize_student(db, student),
        "attendance": {
            "total": overall.applicable,
            "present": overall.present,
            "absent": overall.absent,
            "late": overall.late,
            "excused": overall.excused,
            "percentage": overall.percentage,
            "status": attendance.classify(overall.percentage, rules, overall.applicable > 0),
            "weekly_percentage": weekly.percentage,
            "thresholds": rules,
        },
        "subjects": subjects,
        "counts": {
            "assignments": len(assignments),
            "pending_assignments": len([a for a in assignments if a["status"] != "overdue"]),
            "activities": len(activities),
            "unread_notifications": unread,
            "subjects": len(subjects),
        },
        "upcoming_assignments": upcoming_assignments,
        "recent_activities": activities,
        "recent_updates": updates,
        "recent_attendance": recent_attendance,
    }
