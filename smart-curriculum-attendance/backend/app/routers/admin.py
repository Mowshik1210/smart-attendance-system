"""Admin routes: institution management, analytics, audit log and settings."""
from datetime import date, timedelta
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies.auth import client_ip, require_admin
from app.models import (
    AcademicYear,
    Assignment,
    AttendanceSession,
    AuditLog,
    CurriculumActivity,
    Department,
    Faculty,
    FacultySubject,
    SchoolClass,
    Student,
    Subject,
    SystemSetting,
    User,
    UserRole,
)
from app.schemas import (
    AcademicYearCreate,
    AcademicYearOut,
    AuditLogOut,
    ClassCreate,
    ClassOut,
    DepartmentCreate,
    DepartmentOut,
    FacultyAssignmentCreate,
    FacultyAssignmentOut,
    FacultyCreate,
    FacultyOut,
    FacultyUpdate,
    MessageResponse,
    SettingOut,
    SettingUpdate,
    StudentCreate,
    StudentOut,
    StudentUpdate,
    SubjectCreate,
    SubjectOut,
    SubjectUpdate,
)
from app.services import attendance_service as attendance
from app.services.audit_service import record_audit
from app.utils.security import hash_password
from app.utils.serializers import (
    serialize_class,
    serialize_faculty,
    serialize_student,
    serialize_subject,
)

router = APIRouter(prefix="/api/admin", tags=["Admin"], dependencies=[Depends(require_admin)])


def _unique_username(db: Session, preferred: str) -> str:
    base = preferred.strip().lower().replace(" ", ".")[:50] or "user"
    candidate, counter = base, 1
    while db.query(User).filter(User.username == candidate).first() is not None:
        counter += 1
        candidate = f"{base}{counter}"
    return candidate


def _current_year_id(db: Session) -> Optional[int]:
    year = db.query(AcademicYear).filter(AcademicYear.is_current.is_(True)).first()
    return year.id if year else None


# ------------------------------------------------------------------- departments
@router.get("/departments", response_model=List[DepartmentOut], summary="List departments")
def list_departments(search: Optional[str] = None, db: Session = Depends(get_db)):
    query = db.query(Department)
    if search:
        query = query.filter(Department.name.ilike(f"%{search.strip()}%"))
    return query.order_by(Department.code).all()


@router.post(
    "/departments",
    response_model=DepartmentOut,
    status_code=status.HTTP_201_CREATED,
    summary="Create a department",
)
def create_department(
    payload: DepartmentCreate,
    request: Request,
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    if db.query(Department).filter(Department.code == payload.code.upper()).first():
        raise HTTPException(status_code=409, detail="A department with this code already exists.")
    department = Department(
        name=payload.name.strip(), code=payload.code.upper().strip(), description=payload.description
    )
    db.add(department)
    record_audit(
        db, user_id=user.id, action="department_created", entity_type="department",
        description=f"Created department {payload.code}", ip_address=client_ip(request),
    )
    db.commit()
    db.refresh(department)
    return department


@router.delete("/departments/{department_id}", response_model=MessageResponse)
def delete_department(
    department_id: int,
    request: Request,
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    department = db.get(Department, department_id)
    if department is None:
        raise HTTPException(status_code=404, detail="Department not found.")
    if db.query(Student).filter(Student.department_id == department_id).count():
        raise HTTPException(
            status_code=409, detail="Cannot delete a department that still has students."
        )
    db.delete(department)
    record_audit(
        db, user_id=user.id, action="department_deleted", entity_type="department",
        entity_id=department_id, description=f"Deleted {department.code}",
        ip_address=client_ip(request),
    )
    db.commit()
    return MessageResponse(message="Department deleted.")


# ---------------------------------------------------------------- academic years
@router.get("/academic-years", response_model=List[AcademicYearOut], summary="List academic years")
def list_academic_years(db: Session = Depends(get_db)):
    return db.query(AcademicYear).order_by(AcademicYear.start_date.desc()).all()


@router.post(
    "/academic-years",
    response_model=AcademicYearOut,
    status_code=status.HTTP_201_CREATED,
    summary="Create an academic year",
)
def create_academic_year(
    payload: AcademicYearCreate,
    request: Request,
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    if db.query(AcademicYear).filter(AcademicYear.name == payload.name).first():
        raise HTTPException(status_code=409, detail="This academic year already exists.")
    if payload.is_current:
        db.query(AcademicYear).update({AcademicYear.is_current: False})
    year = AcademicYear(**payload.model_dump())
    db.add(year)
    record_audit(
        db, user_id=user.id, action="academic_year_created", entity_type="academic_year",
        description=f"Created {payload.name}", ip_address=client_ip(request),
    )
    db.commit()
    db.refresh(year)
    return year


@router.put("/academic-years/{year_id}/set-current", response_model=AcademicYearOut)
def set_current_year(
    year_id: int,
    request: Request,
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    year = db.get(AcademicYear, year_id)
    if year is None:
        raise HTTPException(status_code=404, detail="Academic year not found.")
    db.query(AcademicYear).update({AcademicYear.is_current: False})
    year.is_current = True
    record_audit(
        db, user_id=user.id, action="academic_year_activated", entity_type="academic_year",
        entity_id=year_id, description=f"{year.name} set as current",
        ip_address=client_ip(request),
    )
    db.commit()
    db.refresh(year)
    return year


# ----------------------------------------------------------------------- classes
@router.get("/classes", response_model=List[ClassOut], summary="List classes")
def list_classes(
    department_id: Optional[int] = None,
    academic_year_id: Optional[int] = None,
    search: Optional[str] = None,
    db: Session = Depends(get_db),
):
    query = db.query(SchoolClass)
    if department_id:
        query = query.filter(SchoolClass.department_id == department_id)
    if academic_year_id:
        query = query.filter(SchoolClass.academic_year_id == academic_year_id)
    if search:
        query = query.filter(SchoolClass.class_name.ilike(f"%{search.strip()}%"))
    classes = query.order_by(SchoolClass.class_name).all()
    counts = dict(
        db.query(Student.class_id, func.count(Student.id)).group_by(Student.class_id).all()
    )
    return [serialize_class(db, c, int(counts.get(c.id, 0))) for c in classes]


@router.post(
    "/classes", response_model=ClassOut, status_code=status.HTTP_201_CREATED, summary="Create a class"
)
def create_class(
    payload: ClassCreate,
    request: Request,
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    department = db.get(Department, payload.department_id)
    if department is None:
        raise HTTPException(status_code=404, detail="Department not found.")
    if db.get(AcademicYear, payload.academic_year_id) is None:
        raise HTTPException(status_code=404, detail="Academic year not found.")

    class_name = f"{department.code} {payload.year.upper()} {payload.section.upper()}"
    school_class = SchoolClass(
        department_id=payload.department_id,
        academic_year_id=payload.academic_year_id,
        year=payload.year.upper(),
        section=payload.section.upper(),
        semester=payload.semester,
        class_name=class_name,
    )
    db.add(school_class)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="This class already exists.")
    record_audit(
        db, user_id=user.id, action="class_created", entity_type="class",
        entity_id=school_class.id, description=f"Created {class_name}",
        ip_address=client_ip(request),
    )
    db.commit()
    db.refresh(school_class)
    return serialize_class(db, school_class, 0)


@router.delete("/classes/{class_id}", response_model=MessageResponse)
def delete_class(
    class_id: int,
    request: Request,
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    school_class = db.get(SchoolClass, class_id)
    if school_class is None:
        raise HTTPException(status_code=404, detail="Class not found.")
    if db.query(Student).filter(Student.class_id == class_id).count():
        raise HTTPException(status_code=409, detail="Cannot delete a class that has students.")
    name = school_class.class_name
    db.delete(school_class)
    record_audit(
        db, user_id=user.id, action="class_deleted", entity_type="class", entity_id=class_id,
        description=f"Deleted {name}", ip_address=client_ip(request),
    )
    db.commit()
    return MessageResponse(message="Class deleted.")


# ---------------------------------------------------------------------- subjects
@router.get("/subjects", response_model=List[SubjectOut], summary="List subjects")
def list_subjects(
    department_id: Optional[int] = None,
    semester: Optional[int] = None,
    search: Optional[str] = None,
    db: Session = Depends(get_db),
):
    query = db.query(Subject)
    if department_id:
        query = query.filter(Subject.department_id == department_id)
    if semester:
        query = query.filter(Subject.semester == semester)
    if search:
        term = f"%{search.strip()}%"
        query = query.filter(
            (Subject.subject_name.ilike(term)) | (Subject.subject_code.ilike(term))
        )
    return [serialize_subject(db, s) for s in query.order_by(Subject.subject_code).all()]


@router.post(
    "/subjects", response_model=SubjectOut, status_code=status.HTTP_201_CREATED, summary="Create a subject"
)
def create_subject(
    payload: SubjectCreate,
    request: Request,
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    if db.query(Subject).filter(Subject.subject_code == payload.subject_code.upper()).first():
        raise HTTPException(status_code=409, detail="A subject with this code already exists.")
    subject = Subject(**{**payload.model_dump(), "subject_code": payload.subject_code.upper()})
    db.add(subject)
    record_audit(
        db, user_id=user.id, action="subject_created", entity_type="subject",
        description=f"Created {payload.subject_code}", ip_address=client_ip(request),
    )
    db.commit()
    db.refresh(subject)
    return serialize_subject(db, subject)


@router.put("/subjects/{subject_id}", response_model=SubjectOut, summary="Update a subject")
def update_subject(
    subject_id: int,
    payload: SubjectUpdate,
    request: Request,
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    subject = db.get(Subject, subject_id)
    if subject is None:
        raise HTTPException(status_code=404, detail="Subject not found.")
    data = payload.model_dump(exclude_unset=True)
    for field, value in data.items():
        setattr(subject, field, value)
    record_audit(
        db, user_id=user.id, action="subject_updated", entity_type="subject", entity_id=subject_id,
        description=f"Updated fields: {', '.join(data.keys()) or 'none'}",
        ip_address=client_ip(request),
    )
    db.commit()
    db.refresh(subject)
    return serialize_subject(db, subject)


# ---------------------------------------------------------------------- students
@router.get("/students", response_model=List[StudentOut], summary="List/search students")
def list_students(
    class_id: Optional[int] = None,
    department_id: Optional[int] = None,
    search: Optional[str] = None,
    is_active: Optional[bool] = None,
    limit: int = Query(200, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    query = db.query(Student, User).join(User, User.id == Student.user_id)
    if class_id:
        query = query.filter(Student.class_id == class_id)
    if department_id:
        query = query.filter(Student.department_id == department_id)
    if is_active is not None:
        query = query.filter(User.is_active.is_(is_active))
    if search:
        term = f"%{search.strip()}%"
        query = query.filter(
            (User.full_name.ilike(term))
            | (Student.roll_number.ilike(term))
            | (Student.register_number.ilike(term))
            | (User.email.ilike(term))
        )
    rows = query.order_by(Student.roll_number).offset(offset).limit(limit).all()
    return [serialize_student(db, student, user) for student, user in rows]


@router.post(
    "/students", response_model=StudentOut, status_code=status.HTTP_201_CREATED, summary="Create a student"
)
def create_student(
    payload: StudentCreate,
    request: Request,
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    email = payload.email.lower()
    if db.query(User).filter(func.lower(User.email) == email).first():
        raise HTTPException(status_code=409, detail="This email is already registered.")
    if db.query(Student).filter(Student.roll_number == payload.roll_number).first():
        raise HTTPException(status_code=409, detail="This roll number is already in use.")
    if db.query(Student).filter(Student.register_number == payload.register_number).first():
        raise HTTPException(status_code=409, detail="This register number is already in use.")

    account = User(
        username=_unique_username(db, payload.username or payload.roll_number),
        email=email,
        password_hash=hash_password(payload.password),
        role=UserRole.student,
        full_name=payload.full_name.strip(),
        phone=payload.phone,
    )
    db.add(account)
    db.flush()

    student = Student(
        user_id=account.id,
        roll_number=payload.roll_number.strip(),
        register_number=payload.register_number.strip(),
        class_id=payload.class_id,
        department_id=payload.department_id,
        academic_year_id=payload.academic_year_id or _current_year_id(db),
        admission_year=payload.admission_year,
    )
    db.add(student)
    db.flush()
    record_audit(
        db, user_id=user.id, action="student_created", entity_type="student",
        entity_id=student.id, description=f"Created student {payload.roll_number}",
        ip_address=client_ip(request),
    )
    db.commit()
    db.refresh(student)
    return serialize_student(db, student)


@router.put("/students/{student_id}", response_model=StudentOut, summary="Update a student")
def update_student(
    student_id: int,
    payload: StudentUpdate,
    request: Request,
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    student = db.get(Student, student_id)
    if student is None:
        raise HTTPException(status_code=404, detail="Student not found.")
    account = db.get(User, student.user_id)

    data = payload.model_dump(exclude_unset=True)
    for field in ("full_name", "email", "phone", "is_active"):
        if field in data and data[field] is not None:
            setattr(account, field, data[field])
    for field in ("roll_number", "register_number", "class_id", "department_id"):
        if field in data and data[field] is not None:
            setattr(student, field, data[field])

    record_audit(
        db, user_id=user.id, action="student_updated", entity_type="student", entity_id=student_id,
        description=f"Updated fields: {', '.join(data.keys()) or 'none'}",
        ip_address=client_ip(request),
    )
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Roll/register number or email already in use.")
    db.refresh(student)
    return serialize_student(db, student)


@router.put("/students/{student_id}/deactivate", response_model=MessageResponse)
def deactivate_student(
    student_id: int,
    request: Request,
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    student = db.get(Student, student_id)
    if student is None:
        raise HTTPException(status_code=404, detail="Student not found.")
    account = db.get(User, student.user_id)
    account.is_active = not account.is_active
    state = "activated" if account.is_active else "deactivated"
    record_audit(
        db, user_id=user.id, action=f"student_{state}", entity_type="student",
        entity_id=student_id, description=f"{account.full_name} {state}",
        ip_address=client_ip(request),
    )
    db.commit()
    return MessageResponse(message=f"Student {state}.")


# ----------------------------------------------------------------------- faculty
@router.get("/faculty", response_model=List[FacultyOut], summary="List/search faculty")
def list_faculty(
    department_id: Optional[int] = None,
    search: Optional[str] = None,
    db: Session = Depends(get_db),
):
    query = db.query(Faculty, User).join(User, User.id == Faculty.user_id)
    if department_id:
        query = query.filter(Faculty.department_id == department_id)
    if search:
        term = f"%{search.strip()}%"
        query = query.filter(
            (User.full_name.ilike(term))
            | (Faculty.employee_id.ilike(term))
            | (User.email.ilike(term))
        )
    rows = query.order_by(Faculty.employee_id).all()
    return [serialize_faculty(db, faculty, account) for faculty, account in rows]


@router.post(
    "/faculty", response_model=FacultyOut, status_code=status.HTTP_201_CREATED, summary="Create a faculty member"
)
def create_faculty(
    payload: FacultyCreate,
    request: Request,
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    email = payload.email.lower()
    if db.query(User).filter(func.lower(User.email) == email).first():
        raise HTTPException(status_code=409, detail="This email is already registered.")
    if db.query(Faculty).filter(Faculty.employee_id == payload.employee_id).first():
        raise HTTPException(status_code=409, detail="This employee ID is already in use.")

    account = User(
        username=_unique_username(db, payload.username or payload.employee_id),
        email=email,
        password_hash=hash_password(payload.password),
        role=UserRole.faculty,
        full_name=payload.full_name.strip(),
        phone=payload.phone,
    )
    db.add(account)
    db.flush()

    faculty = Faculty(
        user_id=account.id,
        employee_id=payload.employee_id.strip(),
        department_id=payload.department_id,
        designation=payload.designation,
    )
    db.add(faculty)
    db.flush()
    record_audit(
        db, user_id=user.id, action="faculty_created", entity_type="faculty",
        entity_id=faculty.id, description=f"Created faculty {payload.employee_id}",
        ip_address=client_ip(request),
    )
    db.commit()
    db.refresh(faculty)
    return serialize_faculty(db, faculty)


@router.put("/faculty/{faculty_id}", response_model=FacultyOut, summary="Update a faculty member")
def update_faculty(
    faculty_id: int,
    payload: FacultyUpdate,
    request: Request,
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    faculty = db.get(Faculty, faculty_id)
    if faculty is None:
        raise HTTPException(status_code=404, detail="Faculty not found.")
    account = db.get(User, faculty.user_id)

    data = payload.model_dump(exclude_unset=True)
    for field in ("full_name", "email", "phone", "is_active"):
        if field in data and data[field] is not None:
            setattr(account, field, data[field])
    for field in ("department_id", "designation"):
        if field in data and data[field] is not None:
            setattr(faculty, field, data[field])

    record_audit(
        db, user_id=user.id, action="faculty_updated", entity_type="faculty", entity_id=faculty_id,
        description=f"Updated fields: {', '.join(data.keys()) or 'none'}",
        ip_address=client_ip(request),
    )
    db.commit()
    db.refresh(faculty)
    return serialize_faculty(db, faculty)


# ------------------------------------------------------------ faculty assignments
@router.get(
    "/faculty-assignments",
    response_model=List[FacultyAssignmentOut],
    summary="List faculty↔subject↔class assignments",
)
def list_faculty_assignments(
    faculty_id: Optional[int] = None,
    class_id: Optional[int] = None,
    db: Session = Depends(get_db),
):
    query = (
        db.query(FacultySubject, Subject, SchoolClass, User.full_name)
        .join(Subject, Subject.id == FacultySubject.subject_id)
        .join(SchoolClass, SchoolClass.id == FacultySubject.class_id)
        .join(Faculty, Faculty.id == FacultySubject.faculty_id)
        .join(User, User.id == Faculty.user_id)
    )
    if faculty_id:
        query = query.filter(FacultySubject.faculty_id == faculty_id)
    if class_id:
        query = query.filter(FacultySubject.class_id == class_id)
    rows = query.order_by(SchoolClass.class_name, Subject.subject_code).all()
    return [
        {
            "id": link.id,
            "faculty_id": link.faculty_id,
            "subject_id": link.subject_id,
            "class_id": link.class_id,
            "academic_year_id": link.academic_year_id,
            "faculty_name": faculty_name,
            "subject_name": subject.subject_name,
            "subject_code": subject.subject_code,
            "class_name": school_class.class_name,
        }
        for link, subject, school_class, faculty_name in rows
    ]


@router.post(
    "/faculty-assignments",
    response_model=FacultyAssignmentOut,
    status_code=status.HTTP_201_CREATED,
    summary="Assign a faculty member to teach a subject to a class",
)
def create_faculty_assignment(
    payload: FacultyAssignmentCreate,
    request: Request,
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    faculty = db.get(Faculty, payload.faculty_id)
    subject = db.get(Subject, payload.subject_id)
    school_class = db.get(SchoolClass, payload.class_id)
    if not (faculty and subject and school_class):
        raise HTTPException(status_code=404, detail="Faculty, subject or class not found.")

    year_id = payload.academic_year_id or school_class.academic_year_id
    existing = (
        db.query(FacultySubject)
        .filter(
            FacultySubject.faculty_id == payload.faculty_id,
            FacultySubject.subject_id == payload.subject_id,
            FacultySubject.class_id == payload.class_id,
            FacultySubject.academic_year_id == year_id,
        )
        .first()
    )
    if existing:
        raise HTTPException(status_code=409, detail="This assignment already exists.")

    link = FacultySubject(
        faculty_id=payload.faculty_id,
        subject_id=payload.subject_id,
        class_id=payload.class_id,
        academic_year_id=year_id,
    )
    db.add(link)
    db.flush()
    account = db.get(User, faculty.user_id)
    record_audit(
        db, user_id=user.id, action="faculty_assigned", entity_type="faculty_subject",
        entity_id=link.id,
        description=f"{account.full_name} → {subject.subject_code} for {school_class.class_name}",
        ip_address=client_ip(request),
    )
    db.commit()
    db.refresh(link)
    return {
        "id": link.id,
        "faculty_id": link.faculty_id,
        "subject_id": link.subject_id,
        "class_id": link.class_id,
        "academic_year_id": link.academic_year_id,
        "faculty_name": account.full_name,
        "subject_name": subject.subject_name,
        "subject_code": subject.subject_code,
        "class_name": school_class.class_name,
    }


@router.delete("/faculty-assignments/{assignment_id}", response_model=MessageResponse)
def delete_faculty_assignment(
    assignment_id: int,
    request: Request,
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    link = db.get(FacultySubject, assignment_id)
    if link is None:
        raise HTTPException(status_code=404, detail="Assignment not found.")
    db.delete(link)
    record_audit(
        db, user_id=user.id, action="faculty_unassigned", entity_type="faculty_subject",
        entity_id=assignment_id, description="Teaching assignment removed",
        ip_address=client_ip(request),
    )
    db.commit()
    return MessageResponse(message="Teaching assignment removed.")


# --------------------------------------------------------------------- dashboard
@router.get("/dashboard", summary="Institution-level analytics (all values live from the DB)")
def admin_dashboard(db: Session = Depends(get_db)):
    rules = attendance.get_attendance_rules_safe(db)

    total_students = int(db.query(func.count(Student.id)).scalar() or 0)
    total_faculty = int(db.query(func.count(Faculty.id)).scalar() or 0)
    total_departments = int(db.query(func.count(Department.id)).scalar() or 0)
    total_subjects = int(db.query(func.count(Subject.id)).scalar() or 0)
    total_classes = int(db.query(func.count(SchoolClass.id)).scalar() or 0)
    total_sessions = int(db.query(func.count(AttendanceSession.id)).scalar() or 0)
    total_assignments = int(db.query(func.count(Assignment.id)).scalar() or 0)
    total_activities = int(db.query(func.count(CurriculumActivity.id)).scalar() or 0)

    overall = attendance.scope_percentage(db, rules=rules)

    # Department-wise attendance
    department_stats = []
    for department in db.query(Department).order_by(Department.code).all():
        tally = attendance.scope_percentage(db, department_id=department.id, rules=rules)
        department_stats.append(
            {
                "department_id": department.id,
                "label": department.code,
                "name": department.name,
                "percentage": tally.percentage,
                "records": tally.applicable,
            }
        )

    # Class-wise attendance
    class_stats = []
    for school_class in db.query(SchoolClass).order_by(SchoolClass.class_name).all():
        tally = attendance.scope_percentage(db, class_ids=[school_class.id], rules=rules)
        class_stats.append(
            {
                "class_id": school_class.id,
                "label": school_class.class_name,
                "percentage": tally.percentage,
                "records": tally.applicable,
            }
        )

    # Subject-wise attendance
    subject_stats = []
    for subject in db.query(Subject).order_by(Subject.subject_code).all():
        tally = attendance.scope_percentage(db, subject_id=subject.id, rules=rules)
        if tally.applicable:
            subject_stats.append(
                {
                    "subject_id": subject.id,
                    "label": subject.subject_code,
                    "name": subject.subject_name,
                    "percentage": tally.percentage,
                    "records": tally.applicable,
                }
            )

    # Monthly trend (last 6 months)
    today = date.today()
    monthly = []
    for offset in range(5, -1, -1):
        month_end = (today.replace(day=1) - timedelta(days=offset * 30)).replace(day=1)
        next_month = (month_end + timedelta(days=32)).replace(day=1)
        month_last_day = next_month - timedelta(days=1)
        monthly.append(
            {
                "label": month_end.strftime("%b %Y"),
                "percentage": _range_tally(db, month_end, month_last_day, rules),
            }
        )

    # Students below the configured safe threshold
    below = 0
    for student_id, in db.query(Student.id).all():
        tally = attendance.student_overall(db, student_id, rules=rules)
        if tally.applicable > 0 and tally.percentage < float(rules["safe"]):
            below += 1

    return {
        "counts": {
            "students": total_students,
            "faculty": total_faculty,
            "departments": total_departments,
            "subjects": total_subjects,
            "classes": total_classes,
            "sessions": total_sessions,
            "assignments": total_assignments,
            "activities": total_activities,
            "average_attendance": overall.percentage,
            "below_threshold": below,
        },
        "department_attendance": department_stats,
        "class_attendance": class_stats,
        "subject_attendance": subject_stats,
        "monthly_trend": monthly,
        "thresholds": rules,
    }


def _range_tally(db: Session, start: date, end: date, rules) -> float:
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
        .filter(AttendanceSession.session_date >= start, AttendanceSession.session_date <= end)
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


# -------------------------------------------------------------- audit & settings
@router.get("/audit-logs", response_model=List[AuditLogOut], summary="Recent audit log entries")
def list_audit_logs(
    action: Optional[str] = None,
    entity_type: Optional[str] = None,
    limit: int = Query(100, ge=1, le=500),
    db: Session = Depends(get_db),
):
    query = db.query(AuditLog, User.full_name).outerjoin(User, User.id == AuditLog.user_id)
    if action:
        query = query.filter(AuditLog.action == action)
    if entity_type:
        query = query.filter(AuditLog.entity_type == entity_type)
    rows = query.order_by(AuditLog.created_at.desc()).limit(limit).all()
    return [
        {
            "id": log.id,
            "user_id": log.user_id,
            "action": log.action,
            "entity_type": log.entity_type,
            "entity_id": log.entity_id,
            "description": log.description,
            "created_at": log.created_at,
            "ip_address": log.ip_address,
            "user_name": name,
        }
        for log, name in rows
    ]


@router.get("/settings", response_model=List[SettingOut], summary="System settings")
def list_settings(db: Session = Depends(get_db)):
    return db.query(SystemSetting).order_by(SystemSetting.setting_key).all()


@router.put("/settings/{setting_key}", response_model=SettingOut, summary="Update a system setting")
def update_setting(
    setting_key: str,
    payload: SettingUpdate,
    request: Request,
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    setting = (
        db.query(SystemSetting).filter(SystemSetting.setting_key == setting_key).first()
    )
    if setting is None:
        raise HTTPException(status_code=404, detail="Setting not found.")

    if setting_key.endswith("_threshold"):
        try:
            value = float(payload.setting_value)
        except ValueError:
            raise HTTPException(status_code=400, detail="Threshold must be a number.")
        if not 0 <= value <= 100:
            raise HTTPException(status_code=400, detail="Threshold must be between 0 and 100.")

    previous = setting.setting_value
    setting.setting_value = payload.setting_value
    record_audit(
        db, user_id=user.id, action="setting_updated", entity_type="system_setting",
        entity_id=setting.id, description=f"{setting_key}: {previous} → {payload.setting_value}",
        ip_address=client_ip(request),
    )
    db.commit()
    db.refresh(setting)
    return setting
