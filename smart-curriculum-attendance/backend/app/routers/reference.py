"""Shared/reference data available to any authenticated user (dropdowns etc.)."""
from typing import List, Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies.auth import get_current_user
from app.models import AcademicYear, Department, SchoolClass, Student, Subject, User
from app.schemas import AcademicYearOut, ClassOut, DepartmentOut, SubjectOut
from app.services.settings_service import get_attendance_rules
from app.utils.serializers import serialize_class, serialize_subject

router = APIRouter(prefix="/api/reference", tags=["Reference Data"])


@router.get("/departments", response_model=List[DepartmentOut], summary="All departments")
def departments(_: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return db.query(Department).order_by(Department.code).all()


@router.get("/classes", response_model=List[ClassOut], summary="All classes")
def classes(
    department_id: Optional[int] = None,
    search: Optional[str] = Query(None),
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(SchoolClass)
    if department_id:
        query = query.filter(SchoolClass.department_id == department_id)
    if search:
        query = query.filter(SchoolClass.class_name.ilike(f"%{search.strip()}%"))
    items = query.order_by(SchoolClass.class_name).all()
    counts = dict(
        db.query(Student.class_id, func.count(Student.id)).group_by(Student.class_id).all()
    )
    return [serialize_class(db, item, int(counts.get(item.id, 0))) for item in items]


@router.get("/subjects", response_model=List[SubjectOut], summary="All active subjects")
def subjects(
    department_id: Optional[int] = None,
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(Subject).filter(Subject.is_active.is_(True))
    if department_id:
        query = query.filter(Subject.department_id == department_id)
    return [serialize_subject(db, s) for s in query.order_by(Subject.subject_code).all()]


@router.get("/academic-years", response_model=List[AcademicYearOut], summary="All academic years")
def academic_years(_: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return db.query(AcademicYear).order_by(AcademicYear.start_date.desc()).all()


@router.get("/attendance-rules", summary="Attendance thresholds and counting rules")
def attendance_rules(_: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """The frontend reads thresholds from here instead of hard-coding them."""
    return get_attendance_rules(db)
