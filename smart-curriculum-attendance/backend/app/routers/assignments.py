"""Assignment routes. Faculty create/update/delete; students read via /api/students/me."""
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies.auth import client_ip, get_current_user, require_faculty_or_admin
from app.models import (
    Assignment,
    Faculty,
    NotificationType,
    SchoolClass,
    Student,
    Subject,
    User,
    UserRole,
)
from app.schemas import AssignmentCreate, AssignmentOut, AssignmentUpdate, MessageResponse
from app.services import attendance_service as attendance
from app.services.audit_service import record_audit
from app.services.notification_service import notify_class
from app.utils.serializers import serialize_assignment

router = APIRouter(prefix="/api/assignments", tags=["Assignments"])


def _faculty_or_403(db: Session, user: User) -> Faculty:
    faculty = db.query(Faculty).filter(Faculty.user_id == user.id).first()
    if faculty is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No faculty profile is linked to this account.",
        )
    return faculty


def _ensure_can_edit(db: Session, user: User, item: Assignment) -> None:
    if user.role == UserRole.admin:
        return
    faculty = _faculty_or_403(db, user)
    if item.faculty_id != faculty.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only modify assignments you created.",
        )


@router.get("", response_model=List[AssignmentOut], summary="List assignments (role scoped)")
def list_assignments(
    class_id: Optional[int] = None,
    subject_id: Optional[int] = None,
    search: Optional[str] = None,
    status_filter: Optional[str] = Query(None, description="upcoming | due_soon | overdue"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(Assignment)

    if user.role == UserRole.student:
        student = db.query(Student).filter(Student.user_id == user.id).first()
        if student is None or student.class_id is None:
            return []
        query = query.filter(Assignment.class_id == student.class_id)
    elif user.role == UserRole.faculty:
        faculty = _faculty_or_403(db, user)
        query = query.filter(Assignment.faculty_id == faculty.id)

    if class_id:
        query = query.filter(Assignment.class_id == class_id)
    if subject_id:
        query = query.filter(Assignment.subject_id == subject_id)
    if search:
        query = query.filter(Assignment.title.ilike(f"%{search.strip()}%"))

    items = [
        serialize_assignment(db, a) for a in query.order_by(Assignment.due_date.asc()).all()
    ]
    if status_filter:
        items = [item for item in items if item["status"] == status_filter]
    return items


@router.post(
    "",
    response_model=AssignmentOut,
    status_code=status.HTTP_201_CREATED,
    summary="Create an assignment (notifies the class)",
)
def create_assignment(
    payload: AssignmentCreate,
    request: Request,
    user: User = Depends(require_faculty_or_admin),
    db: Session = Depends(get_db),
):
    subject = db.get(Subject, payload.subject_id)
    school_class = db.get(SchoolClass, payload.class_id)
    if subject is None or school_class is None:
        raise HTTPException(status_code=404, detail="Subject or class not found.")

    faculty = _faculty_or_403(db, user)
    if user.role == UserRole.faculty and not attendance.faculty_teaches(
        db, faculty.id, subject_id=payload.subject_id, class_id=payload.class_id
    ):
        raise HTTPException(
            status_code=403, detail="You are not assigned to this subject for this class."
        )

    item = Assignment(
        subject_id=payload.subject_id,
        class_id=payload.class_id,
        faculty_id=faculty.id,
        title=payload.title.strip(),
        description=payload.description,
        due_date=payload.due_date,
        attachment_url=payload.attachment_url,
    )
    db.add(item)
    db.flush()

    notify_class(
        db,
        payload.class_id,
        title="New assignment published",
        message=f"{subject.subject_name}: {item.title} — due {item.due_date.strftime('%d %b %Y')}",
        notification_type=NotificationType.assignment,
        link="/student/assignments",
        commit=False,
    )
    record_audit(
        db,
        user_id=user.id,
        action="assignment_created",
        entity_type="assignment",
        entity_id=item.id,
        description=f"'{item.title}' for {school_class.class_name} / {subject.subject_name}",
        ip_address=client_ip(request),
    )
    db.commit()
    db.refresh(item)
    return serialize_assignment(db, item)


@router.get("/{assignment_id}", response_model=AssignmentOut, summary="Assignment detail")
def get_assignment(
    assignment_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    item = db.get(Assignment, assignment_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Assignment not found.")
    if user.role == UserRole.student:
        student = db.query(Student).filter(Student.user_id == user.id).first()
        if student is None or student.class_id != item.class_id:
            raise HTTPException(status_code=403, detail="This assignment is not for your class.")
    return serialize_assignment(db, item)


@router.put("/{assignment_id}", response_model=AssignmentOut, summary="Update an assignment")
def update_assignment(
    assignment_id: int,
    payload: AssignmentUpdate,
    request: Request,
    user: User = Depends(require_faculty_or_admin),
    db: Session = Depends(get_db),
):
    item = db.get(Assignment, assignment_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Assignment not found.")
    _ensure_can_edit(db, user, item)

    data = payload.model_dump(exclude_unset=True)
    for field, value in data.items():
        setattr(item, field, value)

    record_audit(
        db,
        user_id=user.id,
        action="assignment_updated",
        entity_type="assignment",
        entity_id=item.id,
        description=f"Updated fields: {', '.join(data.keys()) or 'none'}",
        ip_address=client_ip(request),
    )
    db.commit()
    db.refresh(item)
    return serialize_assignment(db, item)


@router.delete("/{assignment_id}", response_model=MessageResponse, summary="Delete an assignment")
def delete_assignment(
    assignment_id: int,
    request: Request,
    user: User = Depends(require_faculty_or_admin),
    db: Session = Depends(get_db),
):
    item = db.get(Assignment, assignment_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Assignment not found.")
    _ensure_can_edit(db, user, item)

    title = item.title
    db.delete(item)
    record_audit(
        db,
        user_id=user.id,
        action="assignment_deleted",
        entity_type="assignment",
        entity_id=assignment_id,
        description=f"Deleted assignment '{title}'",
        ip_address=client_ip(request),
    )
    db.commit()
    return MessageResponse(message="Assignment deleted.")
