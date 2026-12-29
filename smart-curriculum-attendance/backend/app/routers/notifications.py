"""In-app notification routes."""
from typing import List

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies.auth import client_ip, get_current_user, require_faculty_or_admin
from app.models import Notification, User
from app.schemas import MessageResponse, NotificationCreate, NotificationOut
from app.services.audit_service import record_audit
from app.services.notification_service import (
    class_user_ids,
    notify_users,
    role_user_ids,
    unread_count,
)

router = APIRouter(prefix="/api/notifications", tags=["Notifications"])


@router.get("", response_model=List[NotificationOut], summary="My notifications")
def list_notifications(
    unread_only: bool = False,
    limit: int = Query(50, ge=1, le=200),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(Notification).filter(Notification.user_id == user.id)
    if unread_only:
        query = query.filter(Notification.is_read.is_(False))
    return query.order_by(Notification.created_at.desc()).limit(limit).all()


@router.get("/unread-count", summary="Unread notification count for the bell icon")
def get_unread_count(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return {"unread": unread_count(db, user.id)}


@router.put("/{notification_id}/read", response_model=NotificationOut, summary="Mark one as read")
def mark_notification_read(
    notification_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    notification = db.get(Notification, notification_id)
    if notification is None or notification.user_id != user.id:
        raise HTTPException(status_code=404, detail="Notification not found.")
    notification.is_read = True
    db.commit()
    db.refresh(notification)
    return notification


@router.put("/read-all", response_model=MessageResponse, summary="Mark all as read")
def mark_all_read(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    updated = (
        db.query(Notification)
        .filter(Notification.user_id == user.id, Notification.is_read.is_(False))
        .update({Notification.is_read: True}, synchronize_session=False)
    )
    db.commit()
    return MessageResponse(message="All notifications marked as read.", detail=f"{updated} updated.")


@router.post(
    "",
    response_model=MessageResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Send a notification to users, a class, or a role",
)
def send_notification(
    payload: NotificationCreate,
    request: Request,
    user: User = Depends(require_faculty_or_admin),
    db: Session = Depends(get_db),
):
    recipients: List[int] = []
    if payload.user_ids:
        recipients.extend(payload.user_ids)
    if payload.class_id:
        recipients.extend(class_user_ids(db, payload.class_id))
    if payload.role:
        recipients.extend(role_user_ids(db, payload.role))

    if not recipients:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Select at least one recipient: users, a class, or a role.",
        )

    created = notify_users(
        db,
        recipients,
        title=payload.title.strip(),
        message=payload.message,
        notification_type=payload.notification_type,
        commit=False,
    )
    record_audit(
        db,
        user_id=user.id,
        action="notification_sent",
        entity_type="notification",
        entity_id=None,
        description=f"Sent '{payload.title}' to {created} recipient(s)",
        ip_address=client_ip(request),
    )
    db.commit()
    return MessageResponse(message="Notification sent.", detail=f"{created} recipient(s).")


@router.delete("/{notification_id}", response_model=MessageResponse, summary="Delete one of mine")
def delete_notification(
    notification_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    notification = db.get(Notification, notification_id)
    if notification is None or notification.user_id != user.id:
        raise HTTPException(status_code=404, detail="Notification not found.")
    db.delete(notification)
    db.commit()
    return MessageResponse(message="Notification deleted.")
