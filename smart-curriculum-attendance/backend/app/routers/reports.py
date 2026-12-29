"""Report generation: JSON summaries plus CSV and PDF exports (real DB data)."""
import csv
import io
from datetime import date
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies.auth import get_current_user
from app.models import (
    Department,
    Faculty,
    SchoolClass,
    Student,
    Subject,
    User,
    UserRole,
)
from app.services import attendance_service as attendance

router = APIRouter(prefix="/api/reports", tags=["Reports"])

CSV_HEADERS = [
    "Roll Number", "Student Name", "Total Classes", "Present",
    "Absent", "Late", "Excused", "Percentage", "Status",
]


def _authorize_class_scope(db: Session, user: User, class_id: int) -> None:
    """Faculty may only report on their own classes; admins on anything."""
    if user.role == UserRole.admin:
        return
    if user.role == UserRole.faculty:
        faculty = db.query(Faculty).filter(Faculty.user_id == user.id).first()
        if faculty and class_id in attendance.faculty_class_ids(db, faculty.id):
            return
    raise HTTPException(
        status_code=403, detail="You are not authorised to report on this class."
    )


def _safe_filename(*parts: str) -> str:
    cleaned = "_".join(
        "".join(ch for ch in part if ch.isalnum() or ch in ("-", "_", " ")).strip().replace(" ", "_")
        for part in parts
        if part
    )
    return cleaned or "report"


def _build_class_report(
    db: Session,
    class_id: int,
    subject_id: Optional[int],
    from_date: Optional[date],
    to_date: Optional[date],
) -> dict:
    school_class = db.get(SchoolClass, class_id)
    if school_class is None:
        raise HTTPException(status_code=404, detail="Class not found.")
    subject = db.get(Subject, subject_id) if subject_id else None
    if subject_id and subject is None:
        raise HTTPException(status_code=404, detail="Subject not found.")

    rules = attendance.get_attendance_rules_safe(db)
    rows = attendance.class_report_rows(
        db, class_id, subject_id=subject_id, from_date=from_date, to_date=to_date, rules=rules
    )
    total_sessions = attendance.count_sessions(
        db, class_id=class_id, subject_id=subject_id, from_date=from_date, to_date=to_date
    )
    graded = [r for r in rows if r["total"] > 0]
    average = round(sum(r["percentage"] for r in graded) / len(graded), 2) if graded else 0.0

    return {
        "class_id": class_id,
        "class_name": school_class.class_name,
        "subject_id": subject_id,
        "subject_name": subject.subject_name if subject else None,
        "from_date": from_date,
        "to_date": to_date,
        "total_sessions": total_sessions,
        "average_percentage": average,
        "rows": rows,
        "thresholds": rules,
    }


@router.get("/attendance", summary="Class / subject attendance report (JSON)")
def attendance_report(
    class_id: int = Query(..., description="Class to report on"),
    subject_id: Optional[int] = None,
    from_date: Optional[date] = None,
    to_date: Optional[date] = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _authorize_class_scope(db, user, class_id)
    return _build_class_report(db, class_id, subject_id, from_date, to_date)


@router.get("/attendance/export", summary="Export the attendance report as CSV")
def export_attendance_csv(
    class_id: int = Query(...),
    subject_id: Optional[int] = None,
    from_date: Optional[date] = None,
    to_date: Optional[date] = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _authorize_class_scope(db, user, class_id)
    report = _build_class_report(db, class_id, subject_id, from_date, to_date)

    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(["Attendance Report"])
    writer.writerow(["Class", report["class_name"]])
    writer.writerow(["Subject", report["subject_name"] or "All subjects"])
    writer.writerow(["Period", f"{from_date or 'start'} to {to_date or 'today'}"])
    writer.writerow(["Total sessions", report["total_sessions"]])
    writer.writerow(["Average attendance %", report["average_percentage"]])
    writer.writerow([])
    writer.writerow(CSV_HEADERS)
    for row in report["rows"]:
        writer.writerow(
            [
                row["roll_number"], row["student_name"], row["total"], row["present"],
                row["absent"], row["late"], row["excused"], row["percentage"],
                row["status"].upper(),
            ]
        )

    filename = (
        f"Attendance_Report_{_safe_filename(report['class_name'], report['subject_name'] or 'All')}.csv"
    )
    buffer.seek(0)
    return StreamingResponse(
        iter([buffer.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/attendance/export-pdf", summary="Export the attendance report as PDF")
def export_attendance_pdf(
    class_id: int = Query(...),
    subject_id: Optional[int] = None,
    from_date: Optional[date] = None,
    to_date: Optional[date] = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _authorize_class_scope(db, user, class_id)
    report = _build_class_report(db, class_id, subject_id, from_date, to_date)

    try:
        from reportlab.lib import colors
        from reportlab.lib.pagesizes import A4
        from reportlab.lib.styles import getSampleStyleSheet
        from reportlab.lib.units import mm
        from reportlab.platypus import (
            Paragraph,
            SimpleDocTemplate,
            Spacer,
            Table,
            TableStyle,
        )
    except ImportError:  # pragma: no cover - optional dependency
        raise HTTPException(
            status_code=503,
            detail="PDF export is unavailable because reportlab is not installed.",
        )

    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer, pagesize=A4, title="Attendance Report",
        leftMargin=15 * mm, rightMargin=15 * mm, topMargin=15 * mm, bottomMargin=15 * mm,
    )
    styles = getSampleStyleSheet()
    story = [
        Paragraph("Smart Curriculum Activity &amp; Attendance", styles["Title"]),
        Paragraph(
            f"Attendance Report — {report['class_name']} — "
            f"{report['subject_name'] or 'All subjects'}",
            styles["Heading2"],
        ),
        Paragraph(
            f"Period: {from_date or 'start'} to {to_date or 'today'} &nbsp;|&nbsp; "
            f"Sessions: {report['total_sessions']} &nbsp;|&nbsp; "
            f"Average: {report['average_percentage']}%",
            styles["Normal"],
        ),
        Spacer(1, 8 * mm),
    ]

    data = [CSV_HEADERS] + [
        [
            row["roll_number"], row["student_name"], row["total"], row["present"],
            row["absent"], row["late"], row["excused"], f"{row['percentage']}%",
            row["status"].upper(),
        ]
        for row in report["rows"]
    ]
    table = Table(data, repeatRows=1)
    table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1e3a8a")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTSIZE", (0, 0), (-1, -1), 8),
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#cbd5e1")),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f1f5f9")]),
                ("ALIGN", (2, 1), (-1, -1), "CENTER"),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
            ]
        )
    )
    story.append(table)
    doc.build(story)
    buffer.seek(0)

    filename = (
        f"Attendance_Report_{_safe_filename(report['class_name'], report['subject_name'] or 'All')}.pdf"
    )
    return StreamingResponse(
        buffer,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/student/{student_id}", summary="Full attendance report for one student")
def student_report(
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
            raise HTTPException(status_code=403, detail="You can only view your own report.")
    elif user.role == UserRole.faculty:
        _authorize_class_scope(db, user, student.class_id or -1)

    rules = attendance.get_attendance_rules_safe(db)
    overall = attendance.student_overall(
        db, student_id, from_date=from_date, to_date=to_date, rules=rules
    )
    account = db.get(User, student.user_id)
    school_class = db.get(SchoolClass, student.class_id) if student.class_id else None

    return {
        "student": {
            "id": student.id,
            "roll_number": student.roll_number,
            "name": account.full_name if account else None,
            "class_name": school_class.class_name if school_class else None,
        },
        "overall": {
            "total": overall.applicable,
            "present": overall.present,
            "absent": overall.absent,
            "late": overall.late,
            "excused": overall.excused,
            "percentage": overall.percentage,
            "status": attendance.classify(overall.percentage, rules, overall.applicable > 0),
        },
        "subjects": attendance.student_by_subject(
            db, student_id, from_date=from_date, to_date=to_date, rules=rules
        ),
        "thresholds": rules,
    }


@router.get("/student/{student_id}/export", summary="Export a student report as CSV")
def export_student_csv(
    student_id: int,
    from_date: Optional[date] = None,
    to_date: Optional[date] = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    report = student_report(student_id, from_date, to_date, user, db)

    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(["Student Attendance Report"])
    writer.writerow(["Roll Number", report["student"]["roll_number"]])
    writer.writerow(["Name", report["student"]["name"]])
    writer.writerow(["Class", report["student"]["class_name"]])
    writer.writerow([])
    writer.writerow(
        ["Subject Code", "Subject", "Total", "Present", "Absent", "Late", "Excused", "Percentage", "Status"]
    )
    for subject in report["subjects"]:
        writer.writerow(
            [
                subject["subject_code"], subject["subject_name"], subject["total"],
                subject["present"], subject["absent"], subject["late"], subject["excused"],
                subject["percentage"], subject["status"].upper(),
            ]
        )
    overall = report["overall"]
    writer.writerow([])
    writer.writerow(
        ["OVERALL", "", overall["total"], overall["present"], overall["absent"],
         overall["late"], overall["excused"], overall["percentage"], overall["status"].upper()]
    )

    filename = f"Attendance_{_safe_filename(report['student']['roll_number'])}.csv"
    buffer.seek(0)
    return StreamingResponse(
        iter([buffer.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/institution", summary="Institution-wide report (admin only)")
def institution_report(
    department_id: Optional[int] = None,
    below_threshold_only: bool = False,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if user.role != UserRole.admin:
        raise HTTPException(status_code=403, detail="Administrator access required.")

    rules = attendance.get_attendance_rules_safe(db)
    safe_threshold = float(rules["safe"])

    query = db.query(Student, User, SchoolClass, Department).join(
        User, User.id == Student.user_id
    ).outerjoin(SchoolClass, SchoolClass.id == Student.class_id).outerjoin(
        Department, Department.id == Student.department_id
    )
    if department_id:
        query = query.filter(Student.department_id == department_id)

    rows: List[dict] = []
    for student, account, school_class, department in query.order_by(Student.roll_number).all():
        tally = attendance.student_overall(db, student.id, rules=rules)
        status_label = attendance.classify(tally.percentage, rules, tally.applicable > 0)
        if below_threshold_only and (tally.applicable == 0 or tally.percentage >= safe_threshold):
            continue
        rows.append(
            {
                "student_id": student.id,
                "roll_number": student.roll_number,
                "student_name": account.full_name,
                "class_name": school_class.class_name if school_class else None,
                "department": department.code if department else None,
                "total": tally.applicable,
                "present": tally.present,
                "absent": tally.absent,
                "late": tally.late,
                "excused": tally.excused,
                "percentage": tally.percentage,
                "status": status_label,
            }
        )

    graded = [r for r in rows if r["total"] > 0]
    return {
        "count": len(rows),
        "average_percentage": (
            round(sum(r["percentage"] for r in graded) / len(graded), 2) if graded else 0.0
        ),
        "rows": rows,
        "thresholds": rules,
    }


@router.get("/institution/export", summary="Export the institution report as CSV")
def export_institution_csv(
    department_id: Optional[int] = None,
    below_threshold_only: bool = False,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    report = institution_report(department_id, below_threshold_only, user, db)

    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(["Institution Attendance Report"])
    writer.writerow(["Students listed", report["count"]])
    writer.writerow(["Average attendance %", report["average_percentage"]])
    writer.writerow([])
    writer.writerow(
        ["Roll Number", "Student Name", "Class", "Department", "Total",
         "Present", "Absent", "Late", "Excused", "Percentage", "Status"]
    )
    for row in report["rows"]:
        writer.writerow(
            [
                row["roll_number"], row["student_name"], row["class_name"], row["department"],
                row["total"], row["present"], row["absent"], row["late"], row["excused"],
                row["percentage"], row["status"].upper(),
            ]
        )

    buffer.seek(0)
    return StreamingResponse(
        iter([buffer.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="Institution_Attendance_Report.csv"'},
    )
