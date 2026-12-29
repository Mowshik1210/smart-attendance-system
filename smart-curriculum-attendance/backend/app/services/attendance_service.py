"""Attendance domain service: aggregation, percentage calculation and status.

Kept deliberately modular so analytics/AI modules can reuse the same rules later.
"""
from dataclasses import dataclass, field
from datetime import date
from typing import Dict, List, Optional, Sequence

from sqlalchemy import case, func
from sqlalchemy.orm import Session

from app.models import (
    AttendanceRecord,
    AttendanceSession,
    AttendanceStatus,
    Faculty,
    FacultySubject,
    Student,
    Subject,
    User,
)
from app.services.settings_service import get_attendance_rules

STATUS_SAFE = "safe"
STATUS_WARNING = "warning"
STATUS_CRITICAL = "critical"
STATUS_NO_DATA = "no_data"


@dataclass
class AttendanceTally:
    """Raw status counts plus derived attendance metrics."""

    total_records: int = 0
    present: int = 0
    absent: int = 0
    late: int = 0
    excused: int = 0
    rules: Dict[str, object] = field(default_factory=dict)

    @property
    def attended(self) -> int:
        if self.rules.get("late_counts_present", True):
            return self.present + self.late
        return self.present

    @property
    def applicable(self) -> int:
        """Denominator: everything except excused when excused is ignored."""
        if self.rules.get("excused_ignored", True):
            return self.total_records - self.excused
        return self.total_records

    @property
    def percentage(self) -> float:
        denominator = self.applicable
        if denominator <= 0:
            return 0.0
        return round((self.attended / denominator) * 100, 2)


def get_attendance_rules_safe(db: Session) -> Dict[str, object]:
    """Convenience re-export so routers depend on one attendance module only."""
    return get_attendance_rules(db)


def classify(percentage: float, rules: Dict[str, object], has_data: bool = True) -> str:
    """Map a percentage onto SAFE / WARNING / CRITICAL using configurable thresholds."""
    if not has_data:
        return STATUS_NO_DATA
    safe = float(rules.get("safe", 75.0))
    warning = float(rules.get("warning", 65.0))
    if percentage >= safe:
        return STATUS_SAFE
    if percentage >= warning:
        return STATUS_WARNING
    return STATUS_CRITICAL


def _status_case(status: AttendanceStatus):
    return func.sum(case((AttendanceRecord.status == status, 1), else_=0))


def _tally_from_row(row, rules: Dict[str, object]) -> AttendanceTally:
    return AttendanceTally(
        total_records=int(row.total or 0),
        present=int(row.present or 0),
        absent=int(row.absent or 0),
        late=int(row.late or 0),
        excused=int(row.excused or 0),
        rules=rules,
    )


def _base_query(db: Session):
    return (
        db.query(
            func.count(AttendanceRecord.id).label("total"),
            _status_case(AttendanceStatus.present).label("present"),
            _status_case(AttendanceStatus.absent).label("absent"),
            _status_case(AttendanceStatus.late).label("late"),
            _status_case(AttendanceStatus.excused).label("excused"),
        )
        .select_from(AttendanceRecord)
        .join(AttendanceSession, AttendanceSession.id == AttendanceRecord.session_id)
    )


def student_overall(
    db: Session,
    student_id: int,
    *,
    from_date: Optional[date] = None,
    to_date: Optional[date] = None,
    rules: Optional[Dict[str, object]] = None,
) -> AttendanceTally:
    rules = rules or get_attendance_rules(db)
    query = _base_query(db).filter(AttendanceRecord.student_id == student_id)
    if from_date:
        query = query.filter(AttendanceSession.session_date >= from_date)
    if to_date:
        query = query.filter(AttendanceSession.session_date <= to_date)
    return _tally_from_row(query.one(), rules)


def student_by_subject(
    db: Session,
    student_id: int,
    *,
    from_date: Optional[date] = None,
    to_date: Optional[date] = None,
    rules: Optional[Dict[str, object]] = None,
) -> List[Dict[str, object]]:
    """Subject-wise attendance breakdown for one student."""
    rules = rules or get_attendance_rules(db)
    query = (
        db.query(
            Subject.id.label("subject_id"),
            Subject.subject_code.label("subject_code"),
            Subject.subject_name.label("subject_name"),
            func.count(AttendanceRecord.id).label("total"),
            _status_case(AttendanceStatus.present).label("present"),
            _status_case(AttendanceStatus.absent).label("absent"),
            _status_case(AttendanceStatus.late).label("late"),
            _status_case(AttendanceStatus.excused).label("excused"),
        )
        .select_from(AttendanceRecord)
        .join(AttendanceSession, AttendanceSession.id == AttendanceRecord.session_id)
        .join(Subject, Subject.id == AttendanceSession.subject_id)
        .filter(AttendanceRecord.student_id == student_id)
        .group_by(Subject.id, Subject.subject_code, Subject.subject_name)
        .order_by(Subject.subject_name)
    )
    if from_date:
        query = query.filter(AttendanceSession.session_date >= from_date)
    if to_date:
        query = query.filter(AttendanceSession.session_date <= to_date)

    results = []
    for row in query.all():
        tally = _tally_from_row(row, rules)
        results.append(
            {
                "subject_id": row.subject_id,
                "subject_code": row.subject_code,
                "subject_name": row.subject_name,
                "total": tally.applicable,
                "present": tally.present,
                "absent": tally.absent,
                "late": tally.late,
                "excused": tally.excused,
                "percentage": tally.percentage,
                "status": classify(tally.percentage, rules, tally.applicable > 0),
            }
        )
    return results


def class_report_rows(
    db: Session,
    class_id: int,
    *,
    subject_id: Optional[int] = None,
    from_date: Optional[date] = None,
    to_date: Optional[date] = None,
    rules: Optional[Dict[str, object]] = None,
) -> List[Dict[str, object]]:
    """Per-student attendance rows for a class (optionally one subject)."""
    rules = rules or get_attendance_rules(db)

    students = (
        db.query(Student, User.full_name)
        .join(User, User.id == Student.user_id)
        .filter(Student.class_id == class_id)
        .order_by(Student.roll_number)
        .all()
    )

    agg = (
        db.query(
            AttendanceRecord.student_id.label("student_id"),
            func.count(AttendanceRecord.id).label("total"),
            _status_case(AttendanceStatus.present).label("present"),
            _status_case(AttendanceStatus.absent).label("absent"),
            _status_case(AttendanceStatus.late).label("late"),
            _status_case(AttendanceStatus.excused).label("excused"),
        )
        .select_from(AttendanceRecord)
        .join(AttendanceSession, AttendanceSession.id == AttendanceRecord.session_id)
        .filter(AttendanceSession.class_id == class_id)
        .group_by(AttendanceRecord.student_id)
    )
    if subject_id:
        agg = agg.filter(AttendanceSession.subject_id == subject_id)
    if from_date:
        agg = agg.filter(AttendanceSession.session_date >= from_date)
    if to_date:
        agg = agg.filter(AttendanceSession.session_date <= to_date)

    by_student = {row.student_id: row for row in agg.all()}

    rows: List[Dict[str, object]] = []
    for student, full_name in students:
        row = by_student.get(student.id)
        tally = (
            _tally_from_row(row, rules)
            if row is not None
            else AttendanceTally(rules=rules)
        )
        rows.append(
            {
                "student_id": student.id,
                "roll_number": student.roll_number,
                "student_name": full_name,
                "total": tally.applicable,
                "present": tally.present,
                "absent": tally.absent,
                "late": tally.late,
                "excused": tally.excused,
                "percentage": tally.percentage,
                "status": classify(tally.percentage, rules, tally.applicable > 0),
            }
        )
    return rows


def count_sessions(
    db: Session,
    *,
    class_id: Optional[int] = None,
    subject_id: Optional[int] = None,
    faculty_id: Optional[int] = None,
    from_date: Optional[date] = None,
    to_date: Optional[date] = None,
) -> int:
    query = db.query(func.count(AttendanceSession.id))
    if class_id:
        query = query.filter(AttendanceSession.class_id == class_id)
    if subject_id:
        query = query.filter(AttendanceSession.subject_id == subject_id)
    if faculty_id:
        query = query.filter(AttendanceSession.faculty_id == faculty_id)
    if from_date:
        query = query.filter(AttendanceSession.session_date >= from_date)
    if to_date:
        query = query.filter(AttendanceSession.session_date <= to_date)
    return int(query.scalar() or 0)


def scope_percentage(
    db: Session,
    *,
    class_ids: Optional[Sequence[int]] = None,
    subject_id: Optional[int] = None,
    department_id: Optional[int] = None,
    rules: Optional[Dict[str, object]] = None,
) -> AttendanceTally:
    """Aggregate attendance for an arbitrary scope (class list / subject / dept)."""
    from app.models import SchoolClass  # local import avoids a cycle at module load

    rules = rules or get_attendance_rules(db)
    query = _base_query(db)
    if class_ids is not None:
        if not class_ids:
            return AttendanceTally(rules=rules)
        query = query.filter(AttendanceSession.class_id.in_(list(class_ids)))
    if subject_id:
        query = query.filter(AttendanceSession.subject_id == subject_id)
    if department_id:
        query = query.join(
            SchoolClass, SchoolClass.id == AttendanceSession.class_id
        ).filter(SchoolClass.department_id == department_id)
    return _tally_from_row(query.one(), rules)


def faculty_teaches(
    db: Session, faculty_id: int, *, subject_id: int, class_id: int
) -> bool:
    """Authorization check: is this faculty assigned to this subject+class?"""
    return (
        db.query(FacultySubject.id)
        .filter(
            FacultySubject.faculty_id == faculty_id,
            FacultySubject.subject_id == subject_id,
            FacultySubject.class_id == class_id,
        )
        .first()
        is not None
    )


def faculty_class_ids(db: Session, faculty_id: int) -> List[int]:
    rows = (
        db.query(FacultySubject.class_id)
        .filter(FacultySubject.faculty_id == faculty_id)
        .distinct()
        .all()
    )
    return [row[0] for row in rows]


def faculty_subject_ids(db: Session, faculty_id: int) -> List[int]:
    rows = (
        db.query(FacultySubject.subject_id)
        .filter(FacultySubject.faculty_id == faculty_id)
        .distinct()
        .all()
    )
    return [row[0] for row in rows]


def resolve_faculty(db: Session, user: User) -> Optional[Faculty]:
    return db.query(Faculty).filter(Faculty.user_id == user.id).first()
