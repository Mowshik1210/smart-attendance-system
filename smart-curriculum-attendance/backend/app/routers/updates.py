"""Academic update (announcement) routes."""
from datetime import datetime
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies.auth import client_ip, get_current_user, require_faculty_or_admin
from app.models import (
    AcademicUpdate,
    Department,
    NotificationType,
    SchoolClass,
    Student,
    User,
    UserRole,
)
from app.schemas import MessageResponse, UpdateCreate, UpdateOut
from app.services.audit_service import record_audit
from app.services.notification_service import notify_class, notify_users, role_user_ids
from app.utils.serializers import serialize_update

router = APIRouter(prefix="/api/updates", tags=["Academic Updates"])


@router.get("", response_model=List[UpdateOut], summary="List academic updates (role scoped)")
def list_updates(
    priority: Optional[str] = None,
    search: Optional[str] = None,
    include_expired: bool = False,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(AcademicUpdate)

    if user.role == UserRole.student:
        student = db.query(Student).filter(Student.user_id == user.id).first()
        if student is None:
            return []
        query = query.filter(
            or_(
                AcademicUpdate.target_class_id == student.class_id,
                AcademicUpdate.target_class_id.is_(None),
            ),
            or_(
                AcademicUpdate.target_department_id == student.department_id,
                AcademicUpdate.target_department_id.is_(None),
            ),
        )

    if not include_expired:
        now = datetime.now()
        query = query.filter(
            or_(AcademicUpdate.expires_at.is_(None), AcademicUpdate.expires_at >= now)
        )
    if priority:
        query = query.filter(AcademicUpdate.priority == priority)
    if search:
        query = query.filter(AcademicUpdate.title.ilike(f"%{search.strip()}%"))

    return [
        serialize_update(db, item)
        for item in query.order_by(AcademicUpdate.published_at.desc()).all()
    ]


@router.post(
    "",
    response_model=UpdateOut,
    status_code=status.HTTP_201_CREATED,
    summary="Publish an academic update (notifies the target audience)",
)
def create_update(
    payload: UpdateCreate,
    request: Request,
    user: User = Depends(require_faculty_or_admin),
    db: Session = Depends(get_db),
):
    if payload.target_class_id and db.get(SchoolClass, payload.target_class_id) is None:
        raise HTTPException(status_code=404, detail="Target class not found.")
    if payload.target_department_id and db.get(Department, payload.target_department_id) is None:
        raise HTTPException(status_code=404, detail="Target department not found.")

    item = AcademicUpdate(
        title=payload.title.strip(),
        content=payload.content,
        created_by=user.id,
        target_class_id=payload.target_class_id,
        target_department_id=payload.target_department_id,
        expires_at=payload.expires_at,
        priority=payload.priority,
    )
    db.add(item)
    db.flush()

    if payload.target_class_id:
        notify_class(
            db,
            payload.target_class_id,
            title=f"Academic update: {item.title}",
            message=item.content[:280],
            notification_type=NotificationType.update,
            link="/student/updates",
            commit=False,
        )
    else:
        recipients = role_user_ids(db, UserRole.student)
        if payload.target_department_id:
            department_students = {
                row[0]
                for row in db.query(Student.user_id)
                .filter(Student.department_id == payload.target_department_id)
                .all()
            }
            recipients = [uid for uid in recipients if uid in department_students]
        notify_users(
            db,
            recipients,
            title=f"Academic update: {item.title}",
            message=item.content[:280],
            notification_type=NotificationType.update,
            link="/student/updates",
            commit=False,
        )

    record_audit(
        db,
        user_id=user.id,
        action="update_published",
        entity_type="academic_update",
        entity_id=item.id,
        description=f"Published '{item.title}' with priority {item.priority.value}",
        ip_address=client_ip(request),
    )
    db.commit()
    db.refresh(item)
    return serialize_update(db, item)


@router.delete("/{update_id}", response_model=MessageResponse, summary="Delete an update")
def delete_update(
    update_id: int,
    request: Request,
    user: User = Depends(require_faculty_or_admin),
    db: Session = Depends(get_db),
):
    item = db.get(AcademicUpdate, update_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Academic update not found.")
    if user.role == UserRole.faculty and item.created_by != user.id:
        raise HTTPException(status_code=403, detail="You can only delete your own updates.")

    title = item.title
    db.delete(item)
    record_audit(
        db,
        user_id=user.id,
        action="update_deleted",
        entity_type="academic_update",
        entity_id=update_id,
        description=f"Deleted update '{title}'",
        ip_address=client_ip(request),
    )
    db.commit()
    return MessageResponse(message="Academic update deleted.")
