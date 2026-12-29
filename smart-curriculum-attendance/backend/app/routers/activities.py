"""Curriculum activity routes."""
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies.auth import client_ip, get_current_user, require_faculty_or_admin
from app.models import (
    CurriculumActivity,
    Faculty,
    NotificationType,
    SchoolClass,
    Student,
    Subject,
    User,
    UserRole,
)
from app.schemas import ActivityCreate, ActivityOut, ActivityUpdate, MessageResponse
from app.services import attendance_service as attendance
from app.services.audit_service import record_audit
from app.services.notification_service import notify_class
from app.utils.serializers import serialize_activity

router = APIRouter(prefix="/api/activities", tags=["Curriculum Activities"])


def _faculty_or_404(db: Session, user: User) -> Faculty:
    faculty = db.query(Faculty).filter(Faculty.user_id == user.id).first()
    if faculty is None:
        raise HTTPException(
            status_code=404, detail="No faculty profile is linked to this account."
        )
    return faculty


@router.get("", response_model=List[ActivityOut], summary="List activities (role scoped)")
def list_activities(
    class_id: Optional[int] = None,
    subject_id: Optional[int] = None,
    activity_type: Optional[str] = None,
    search: Optional[str] = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(CurriculumActivity)

    if user.role == UserRole.student:
        student = db.query(Student).filter(Student.user_id == user.id).first()
        if student is None or student.class_id is None:
            return []
        query = query.filter(CurriculumActivity.class_id == student.class_id)
    elif user.role == UserRole.faculty:
        faculty = _faculty_or_404(db, user)
        query = query.filter(CurriculumActivity.faculty_id == faculty.id)

    if class_id:
        query = query.filter(CurriculumActivity.class_id == class_id)
    if subject_id:
        query = query.filter(CurriculumActivity.subject_id == subject_id)
    if activity_type:
        query = query.filter(CurriculumActivity.activity_type == activity_type)
    if search:
        query = query.filter(CurriculumActivity.title.ilike(f"%{search.strip()}%"))

    return [
        serialize_activity(db, item)
        for item in query.order_by(CurriculumActivity.activity_date.desc()).all()
    ]


@router.post(
    "",
    response_model=ActivityOut,
    status_code=status.HTTP_201_CREATED,
    summary="Create a curriculum activity (notifies the class)",
)
def create_activity(
    payload: ActivityCreate,
    request: Request,
    user: User = Depends(require_faculty_or_admin),
    db: Session = Depends(get_db),
):
    subject = db.get(Subject, payload.subject_id)
    school_class = db.get(SchoolClass, payload.class_id)
    if subject is None or school_class is None:
        raise HTTPException(status_code=404, detail="Subject or class not found.")

    faculty = _faculty_or_404(db, user)
    if user.role == UserRole.faculty and not attendance.faculty_teaches(
        db, faculty.id, subject_id=payload.subject_id, class_id=payload.class_id
    ):
        raise HTTPException(
            status_code=403, detail="You are not assigned to this subject for this class."
        )

    item = CurriculumActivity(
        subject_id=payload.subject_id,
        class_id=payload.class_id,
        faculty_id=faculty.id,
        title=payload.title.strip(),
        description=payload.description,
        activity_type=payload.activity_type,
        activity_date=payload.activity_date,
    )
    db.add(item)
    db.flush()

    notify_class(
        db,
        payload.class_id,
        title="New curriculum activity",
        message=(
            f"{item.activity_type.value.title()} — {item.title} "
            f"({subject.subject_name}) on {item.activity_date.strftime('%d %b %Y')}"
        ),
        notification_type=NotificationType.activity,
        link="/student/activities",
        commit=False,
    )
    record_audit(
        db,
        user_id=user.id,
        action="activity_created",
        entity_type="curriculum_activity",
        entity_id=item.id,
        description=f"'{item.title}' for {school_class.class_name}",
        ip_address=client_ip(request),
    )
    db.commit()
    db.refresh(item)
    return serialize_activity(db, item)


@router.put("/{activity_id}", response_model=ActivityOut, summary="Update an activity")
def update_activity(
    activity_id: int,
    payload: ActivityUpdate,
    request: Request,
    user: User = Depends(require_faculty_or_admin),
    db: Session = Depends(get_db),
):
    item = db.get(CurriculumActivity, activity_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Activity not found.")
    if user.role == UserRole.faculty and item.faculty_id != _faculty_or_404(db, user).id:
        raise HTTPException(status_code=403, detail="You can only modify your own activities.")

    data = payload.model_dump(exclude_unset=True)
    for field, value in data.items():
        setattr(item, field, value)

    record_audit(
        db,
        user_id=user.id,
        action="activity_updated",
        entity_type="curriculum_activity",
        entity_id=item.id,
        description=f"Updated fields: {', '.join(data.keys()) or 'none'}",
        ip_address=client_ip(request),
    )
    db.commit()
    db.refresh(item)
    return serialize_activity(db, item)


@router.delete("/{activity_id}", response_model=MessageResponse, summary="Delete an activity")
def delete_activity(
    activity_id: int,
    request: Request,
    user: User = Depends(require_faculty_or_admin),
    db: Session = Depends(get_db),
):
    item = db.get(CurriculumActivity, activity_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Activity not found.")
    if user.role == UserRole.faculty and item.faculty_id != _faculty_or_404(db, user).id:
        raise HTTPException(status_code=403, detail="You can only delete your own activities.")

    title = item.title
    db.delete(item)
    record_audit(
        db,
        user_id=user.id,
        action="activity_deleted",
        entity_type="curriculum_activity",
        entity_id=activity_id,
        description=f"Deleted activity '{title}'",
        ip_address=client_ip(request),
    )
    db.commit()
    return MessageResponse(message="Activity deleted.")
