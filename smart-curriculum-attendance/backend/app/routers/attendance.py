"""Attendance routes: sessions, marking, editing, history and statistics."""
from datetime import date
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies.auth import (
    client_ip,
    get_current_user,
    require_faculty_or_admin,
)
from app.models import (
    AttendanceRecord,
    AttendanceSession,
    AttendanceStatus,
    Faculty,
    SchoolClass,
    Student,
    Subject,
    User,
    UserRole,
)
from app.schemas import (
    AttendanceBulkCreate,
    AttendanceRecordOut,
    AttendanceRecordUpdate,
    AttendanceSessionCreate,
    AttendanceSessionOut,
    MessageResponse,
    SessionRoster,
)
from app.services import attendance_service as attendance
from app.services.audit_service import record_audit
from app.services.notification_service import create_notification
from app.models import NotificationType
from app.utils.serializers import serialize_session

router = APIRouter(prefix="/api/attendance", tags=["Attendance"])


def _faculty_for(db: Session, user: User) -> Optional[Faculty]:
    return db.query(Faculty).filter(Faculty.user_id == user.id).first()


def _authorize_session_scope(db: Session, user: User, subject_id: int, class_id: int) -> Faculty:
    """Admins may act anywhere; faculty only on their own assigned subject+class."""
    faculty = _faculty_for(db, user)

    if user.role == UserRole.admin:
        if faculty is None:
            # Admin acting without a faculty profile: attribute to any faculty of that class.
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Attendance must be recorded by a faculty account.",
            )
        return faculty

    if faculty is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No faculty profile is linked to this account.",
        )
    if not attendance.faculty_teaches(db, faculty.id, subject_id=subject_id, class_id=class_id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not assigned to this subject for this class.",
        )
    return faculty


def _session_counts(db: Session, session_id: int, class_id: int) -> dict:
    rows = (
        db.query(AttendanceRecord.status, func.count(AttendanceRecord.id))
        .filter(AttendanceRecord.session_id == session_id)
        .group_by(AttendanceRecord.status)
        .all()
    )
    counts = {status_value.value: 0 for status_value in AttendanceStatus}
    for status_value, count in rows:
        counts[status_value.value] = int(count)
    total_students = db.query(func.count(Student.id)).filter(Student.class_id == class_id).scalar()
    return {
        "present_count": counts["present"],
        "absent_count": counts["absent"],
        "late_count": counts["late"],
        "excused_count": counts["excused"],
        "marked_count": sum(counts.values()),
        "total_students": int(total_students or 0),
    }


@router.post(
    "/sessions",
    response_model=AttendanceSessionOut,
    status_code=status.HTTP_201_CREATED,
    summary="Create (or fetch) an attendance session for a class period",
)
def create_session(
    payload: AttendanceSessionCreate,
    request: Request,
    user: User = Depends(require_faculty_or_admin),
    db: Session = Depends(get_db),
):
    subject = db.get(Subject, payload.subject_id)
    school_class = db.get(SchoolClass, payload.class_id)
    if subject is None or school_class is None:
        raise HTTPException(status_code=404, detail="Subject or class not found.")

    faculty = _authorize_session_scope(db, user, payload.subject_id, payload.class_id)

    existing = (
        db.query(AttendanceSession)
        .filter(
            AttendanceSession.subject_id == payload.subject_id,
            AttendanceSession.class_id == payload.class_id,
            AttendanceSession.session_date == payload.session_date,
            AttendanceSession.start_time == payload.start_time,
        )
        .first()
    )
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An attendance session already exists for this class, subject, date and time.",
        )

    session = AttendanceSession(
        subject_id=payload.subject_id,
        class_id=payload.class_id,
        faculty_id=faculty.id,
        session_date=payload.session_date,
        start_time=payload.start_time,
        end_time=payload.end_time,
        topic=payload.topic,
    )
    db.add(session)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A duplicate attendance session was detected.",
        )

    record_audit(
        db,
        user_id=user.id,
        action="attendance_session_created",
        entity_type="attendance_session",
        entity_id=session.id,
        description=(
            f"Session for {subject.subject_name} / {school_class.class_name} "
            f"on {payload.session_date}"
        ),
        ip_address=client_ip(request),
    )
    db.commit()
    db.refresh(session)
    return serialize_session(db, session, _session_counts(db, session.id, session.class_id))


@router.get("/sessions", response_model=List[AttendanceSessionOut], summary="List sessions")
def list_sessions(
    class_id: Optional[int] = None,
    subject_id: Optional[int] = None,
    from_date: Optional[date] = None,
    to_date: Optional[date] = None,
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    user: User = Depends(require_faculty_or_admin),
    db: Session = Depends(get_db),
):
    query = db.query(AttendanceSession)

    if user.role == UserRole.faculty:
        faculty = _faculty_for(db, user)
        if faculty is None:
            return []
        query = query.filter(AttendanceSession.faculty_id == faculty.id)

    if class_id:
        query = query.filter(AttendanceSession.class_id == class_id)
    if subject_id:
        query = query.filter(AttendanceSession.subject_id == subject_id)
    if from_date:
        query = query.filter(AttendanceSession.session_date >= from_date)
    if to_date:
        query = query.filter(AttendanceSession.session_date <= to_date)

    sessions = (
        query.order_by(
            AttendanceSession.session_date.desc(), AttendanceSession.start_time.desc()
        )
        .offset(offset)
        .limit(limit)
        .all()
    )
    return [
        serialize_session(db, s, _session_counts(db, s.id, s.class_id)) for s in sessions
    ]


@router.get(
    "/session/{session_id}",
    response_model=SessionRoster,
    summary="Session detail with the full class roster and current statuses",
)
def get_session(
    session_id: int,
    user: User = Depends(require_faculty_or_admin),
    db: Session = Depends(get_db),
):
    session = db.get(AttendanceSession, session_id)
    if session is None:
        raise HTTPException(status_code=404, detail="Attendance session not found.")

    if user.role == UserRole.faculty:
        faculty = _faculty_for(db, user)
        if faculty is None or not attendance.faculty_teaches(
            db, faculty.id, subject_id=session.subject_id, class_id=session.class_id
        ):
            raise HTTPException(
                status_code=403, detail="You are not authorised to view this session."
            )

    roster = (
        db.query(Student, User.full_name)
        .join(User, User.id == Student.user_id)
        .filter(Student.class_id == session.class_id, User.is_active.is_(True))
        .order_by(Student.roll_number)
        .all()
    )
    existing = {
        record.student_id: record.status
        for record in db.query(AttendanceRecord).filter(
            AttendanceRecord.session_id == session_id
        )
    }

    students = [
        {
            "student_id": student.id,
            "roll_number": student.roll_number,
            "register_number": student.register_number,
            "full_name": full_name,
            "status": existing.get(student.id),
        }
        for student, full_name in roster
    ]
    return {
        "session": serialize_session(
            db, session, _session_counts(db, session.id, session.class_id)
        ),
        "students": students,
    }


@router.post(
    "/records",
    response_model=MessageResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Save attendance for a session (idempotent upsert per student)",
)
def save_records(
    payload: AttendanceBulkCreate,
    request: Request,
    user: User = Depends(require_faculty_or_admin),
    db: Session = Depends(get_db),
):
    session = db.get(AttendanceSession, payload.session_id)
    if session is None:
        raise HTTPException(status_code=404, detail="Attendance session not found.")

    _authorize_session_scope(db, user, session.subject_id, session.class_id)

    class_student_ids = {
        row[0]
        for row in db.query(Student.id).filter(Student.class_id == session.class_id).all()
    }
    submitted_ids = [entry.student_id for entry in payload.records]
    if len(submitted_ids) != len(set(submitted_ids)):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Duplicate students were submitted in the same request.",
        )
    invalid = set(submitted_ids) - class_student_ids
    if invalid:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="One or more students do not belong to this class.",
        )

    existing = {
        record.student_id: record
        for record in db.query(AttendanceRecord).filter(
            AttendanceRecord.session_id == session.id
        )
    }

    created, updated = 0, 0
    for entry in payload.records:
        record = existing.get(entry.student_id)
        if record is None:
            db.add(
                AttendanceRecord(
                    session_id=session.id,
                    student_id=entry.student_id,
                    status=entry.status,
                    marked_by=user.id,
                )
            )
            created += 1
        elif record.status != entry.status:
            record.status = entry.status
            record.marked_by = user.id
            updated += 1

    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Duplicate attendance detected for a student in this session.",
        )

    subject = db.get(Subject, session.subject_id)
    record_audit(
        db,
        user_id=user.id,
        action="attendance_saved",
        entity_type="attendance_session",
        entity_id=session.id,
        description=(
            f"{created} record(s) created, {updated} updated for "
            f"{subject.subject_name if subject else 'subject'} on {session.session_date}"
        ),
        ip_address=client_ip(request),
    )
    db.commit()
    return MessageResponse(
        message="Attendance saved successfully.",
        detail=f"{created} new record(s), {updated} updated.",
    )


@router.put(
    "/records/{record_id}",
    response_model=AttendanceRecordOut,
    summary="Edit a single attendance record (audited)",
)
def update_record(
    record_id: int,
    payload: AttendanceRecordUpdate,
    request: Request,
    user: User = Depends(require_faculty_or_admin),
    db: Session = Depends(get_db),
):
    record = db.get(AttendanceRecord, record_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Attendance record not found.")

    session = db.get(AttendanceSession, record.session_id)
    _authorize_session_scope(db, user, session.subject_id, session.class_id)

    previous = record.status
    if previous == payload.status:
        student = db.get(Student, record.student_id)
        student_user = db.get(User, student.user_id) if student else None
        return {
            **{
                key: getattr(record, key)
                for key in ("id", "session_id", "student_id", "status", "marked_at", "marked_by")
            },
            "roll_number": student.roll_number if student else None,
            "student_name": student_user.full_name if student_user else None,
        }

    record.status = payload.status
    record.marked_by = user.id

    student = db.get(Student, record.student_id)
    student_user = db.get(User, student.user_id) if student else None
    subject = db.get(Subject, session.subject_id)

    description = (
        f"{user.full_name} changed {student_user.full_name if student_user else 'student'} "
        f"({student.roll_number if student else '-'}) from {previous.value} to "
        f"{payload.status.value} for {subject.subject_name if subject else 'subject'} "
        f"on {session.session_date}"
    )
    if payload.reason:
        description += f" — reason: {payload.reason}"

    record_audit(
        db,
        user_id=user.id,
        action="attendance_edited",
        entity_type="attendance_record",
        entity_id=record.id,
        description=description,
        ip_address=client_ip(request),
    )

    if student_user:
        create_notification(
            db,
            user_id=student_user.id,
            title="Attendance updated",
            message=(
                f"Your attendance for {subject.subject_name if subject else 'a subject'} on "
                f"{session.session_date} was changed from {previous.value} to {payload.status.value}."
            ),
            notification_type=NotificationType.attendance,
            link="/student/attendance",
            commit=False,
        )

    db.commit()
    db.refresh(record)
    return {
        **{
            key: getattr(record, key)
            for key in ("id", "session_id", "student_id", "status", "marked_at", "marked_by")
        },
        "roll_number": student.roll_number if student else None,
        "student_name": student_user.full_name if student_user else None,
    }


@router.get(
    "/student/{student_id}",
    summary="Attendance summary for a student (self, teaching faculty, or admin)",
)
def student_attendance(
    student_id: int,
    from_date: Optional[date] = None,
    to_date: Optional[date] = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    student = db.get(Student, student_id)
    if student is None:
        raise HTTPException(status_code=404, detail="Student not found.")

    if user.role == UserRole.student:
        own = db.query(Student).filter(Student.user_id == user.id).first()
        if own is None or own.id != student_id:
            raise HTTPException(
                status_code=403, detail="You can only view your own attendance."
            )
    elif user.role == UserRole.faculty:
        faculty = _faculty_for(db, user)
        if faculty is None or student.class_id not in attendance.faculty_class_ids(db, faculty.id):
            raise HTTPException(
                status_code=403, detail="This student is not in one of your classes."
            )

    rules = attendance.get_attendance_rules_safe(db)
    overall = attendance.student_overall(
        db, student_id, from_date=from_date, to_date=to_date, rules=rules
    )
    subjects = attendance.student_by_subject(
        db, student_id, from_date=from_date, to_date=to_date, rules=rules
    )
    return {
        "student_id": student_id,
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


@router.get("/subject/{subject_id}", summary="Attendance statistics for a subject")
def subject_attendance(
    subject_id: int,
    class_id: int = Query(..., description="Class the statistics are scoped to"),
    from_date: Optional[date] = None,
    to_date: Optional[date] = None,
    user: User = Depends(require_faculty_or_admin),
    db: Session = Depends(get_db),
):
    subject = db.get(Subject, subject_id)
    school_class = db.get(SchoolClass, class_id)
    if subject is None or school_class is None:
        raise HTTPException(status_code=404, detail="Subject or class not found.")

    if user.role == UserRole.faculty:
        faculty = _faculty_for(db, user)
        if faculty is None or not attendance.faculty_teaches(
            db, faculty.id, subject_id=subject_id, class_id=class_id
        ):
            raise HTTPException(
                status_code=403, detail="You are not assigned to this subject for this class."
            )

    rules = attendance.get_attendance_rules_safe(db)
    rows = attendance.class_report_rows(
        db, class_id, subject_id=subject_id, from_date=from_date, to_date=to_date, rules=rules
    )
    total_sessions = attendance.count_sessions(
        db, class_id=class_id, subject_id=subject_id, from_date=from_date, to_date=to_date
    )
    average = round(sum(r["percentage"] for r in rows) / len(rows), 2) if rows else 0.0
    return {
        "subject_id": subject_id,
        "subject_name": subject.subject_name,
        "class_id": class_id,
        "class_name": school_class.class_name,
        "total_sessions": total_sessions,
        "average_percentage": average,
        "rows": rows,
        "thresholds": rules,
    }
