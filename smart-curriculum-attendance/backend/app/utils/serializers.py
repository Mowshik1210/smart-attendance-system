"""Shared helpers for building enriched API responses."""
from datetime import date
from typing import Optional

from sqlalchemy.orm import Session

from app.models import (
    Assignment,
    AttendanceSession,
    CurriculumActivity,
    Department,
    Faculty,
    SchoolClass,
    Student,
    Subject,
    User,
)


def assignment_status(due_date: date, today: Optional[date] = None) -> tuple[str, int]:
    """Return (status, days_remaining) for an assignment due date."""
    today = today or date.today()
    days = (due_date - today).days
    if days < 0:
        return "overdue", days
    if days <= 2:
        return "due_soon", days
    return "upcoming", days


def serialize_assignment(db: Session, item: Assignment) -> dict:
    status, days = assignment_status(item.due_date)
    subject = db.get(Subject, item.subject_id)
    school_class = db.get(SchoolClass, item.class_id)
    faculty = db.get(Faculty, item.faculty_id)
    faculty_user = db.get(User, faculty.user_id) if faculty else None
    return {
        "id": item.id,
        "subject_id": item.subject_id,
        "class_id": item.class_id,
        "faculty_id": item.faculty_id,
        "title": item.title,
        "description": item.description,
        "due_date": item.due_date,
        "attachment_url": item.attachment_url,
        "created_at": item.created_at,
        "subject_name": subject.subject_name if subject else None,
        "subject_code": subject.subject_code if subject else None,
        "class_name": school_class.class_name if school_class else None,
        "faculty_name": faculty_user.full_name if faculty_user else None,
        "status": status,
        "days_remaining": days,
    }


def serialize_activity(db: Session, item: CurriculumActivity) -> dict:
    subject = db.get(Subject, item.subject_id)
    school_class = db.get(SchoolClass, item.class_id)
    faculty = db.get(Faculty, item.faculty_id)
    faculty_user = db.get(User, faculty.user_id) if faculty else None
    return {
        "id": item.id,
        "subject_id": item.subject_id,
        "class_id": item.class_id,
        "faculty_id": item.faculty_id,
        "title": item.title,
        "description": item.description,
        "activity_type": item.activity_type,
        "activity_date": item.activity_date,
        "created_at": item.created_at,
        "subject_name": subject.subject_name if subject else None,
        "class_name": school_class.class_name if school_class else None,
        "faculty_name": faculty_user.full_name if faculty_user else None,
    }


def serialize_session(db: Session, session: AttendanceSession, counts: dict | None = None) -> dict:
    subject = db.get(Subject, session.subject_id)
    school_class = db.get(SchoolClass, session.class_id)
    faculty = db.get(Faculty, session.faculty_id)
    faculty_user = db.get(User, faculty.user_id) if faculty else None
    payload = {
        "id": session.id,
        "subject_id": session.subject_id,
        "class_id": session.class_id,
        "faculty_id": session.faculty_id,
        "session_date": session.session_date,
        "start_time": session.start_time,
        "end_time": session.end_time,
        "topic": session.topic,
        "created_at": session.created_at,
        "subject_name": subject.subject_name if subject else None,
        "subject_code": subject.subject_code if subject else None,
        "class_name": school_class.class_name if school_class else None,
        "faculty_name": faculty_user.full_name if faculty_user else None,
    }
    if counts:
        payload.update(counts)
    return payload


def serialize_update(db: Session, item) -> dict:
    author = db.get(User, item.created_by)
    target_label = "All students"
    if item.target_class_id:
        school_class = db.get(SchoolClass, item.target_class_id)
        target_label = school_class.class_name if school_class else "Class"
    elif item.target_department_id:
        department = db.get(Department, item.target_department_id)
        target_label = department.name if department else "Department"
    return {
        "id": item.id,
        "title": item.title,
        "content": item.content,
        "created_by": item.created_by,
        "target_class_id": item.target_class_id,
        "target_department_id": item.target_department_id,
        "published_at": item.published_at,
        "expires_at": item.expires_at,
        "priority": item.priority,
        "author_name": author.full_name if author else None,
        "target_label": target_label,
    }


def serialize_student(db: Session, student: Student, user: User | None = None) -> dict:
    user = user or db.get(User, student.user_id)
    school_class = db.get(SchoolClass, student.class_id) if student.class_id else None
    department = db.get(Department, student.department_id) if student.department_id else None
    return {
        "id": student.id,
        "user_id": student.user_id,
        "roll_number": student.roll_number,
        "register_number": student.register_number,
        "class_id": student.class_id,
        "department_id": student.department_id,
        "admission_year": student.admission_year,
        "full_name": user.full_name if user else None,
        "email": user.email if user else None,
        "phone": user.phone if user else None,
        "is_active": user.is_active if user else None,
        "class_name": school_class.class_name if school_class else None,
        "department_name": department.name if department else None,
    }


def serialize_faculty(db: Session, faculty: Faculty, user: User | None = None) -> dict:
    user = user or db.get(User, faculty.user_id)
    department = db.get(Department, faculty.department_id) if faculty.department_id else None
    return {
        "id": faculty.id,
        "user_id": faculty.user_id,
        "employee_id": faculty.employee_id,
        "department_id": faculty.department_id,
        "designation": faculty.designation,
        "full_name": user.full_name if user else None,
        "email": user.email if user else None,
        "phone": user.phone if user else None,
        "is_active": user.is_active if user else None,
        "department_name": department.name if department else None,
    }


def serialize_class(db: Session, school_class: SchoolClass, student_count: int | None = None) -> dict:
    department = db.get(Department, school_class.department_id)
    return {
        "id": school_class.id,
        "department_id": school_class.department_id,
        "academic_year_id": school_class.academic_year_id,
        "year": school_class.year,
        "section": school_class.section,
        "semester": school_class.semester,
        "class_name": school_class.class_name,
        "department_name": department.name if department else None,
        "student_count": student_count,
    }


def serialize_subject(db: Session, subject: Subject) -> dict:
    department = db.get(Department, subject.department_id) if subject.department_id else None
    return {
        "id": subject.id,
        "subject_code": subject.subject_code,
        "subject_name": subject.subject_name,
        "credits": subject.credits,
        "semester": subject.semester,
        "department_id": subject.department_id,
        "is_active": subject.is_active,
        "department_name": department.name if department else None,
    }
