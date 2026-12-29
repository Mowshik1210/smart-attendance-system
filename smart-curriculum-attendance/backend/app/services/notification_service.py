"""Notification fan-out service. In-app now; push-ready later."""
from typing import Iterable, List, Optional, Sequence

from sqlalchemy.orm import Session

from app.models import Notification, NotificationType, Student, User, UserRole


def create_notification(
    db: Session,
    *,
    user_id: int,
    title: str,
    message: str,
    notification_type: NotificationType = NotificationType.system,
    link: Optional[str] = None,
    commit: bool = True,
) -> Notification:
    notification = Notification(
        user_id=user_id,
        title=title,
        message=message,
        notification_type=notification_type,
        link=link,
    )
    db.add(notification)
    if commit:
        db.commit()
        db.refresh(notification)
    return notification


def notify_users(
    db: Session,
    user_ids: Iterable[int],
    *,
    title: str,
    message: str,
    notification_type: NotificationType = NotificationType.system,
    link: Optional[str] = None,
    commit: bool = True,
) -> int:
    """Create one notification per user id. Returns the number created."""
    unique_ids = {int(uid) for uid in user_ids}
    if not unique_ids:
        return 0
    db.add_all(
        [
            Notification(
                user_id=uid,
                title=title,
                message=message,
                notification_type=notification_type,
                link=link,
            )
            for uid in unique_ids
        ]
    )
    if commit:
        db.commit()
    return len(unique_ids)


def class_user_ids(db: Session, class_id: int) -> List[int]:
    """User ids of every active student in a class."""
    rows = (
        db.query(User.id)
        .join(Student, Student.user_id == User.id)
        .filter(Student.class_id == class_id, User.is_active.is_(True))
        .all()
    )
    return [row[0] for row in rows]


def role_user_ids(db: Session, role: UserRole) -> List[int]:
    rows = db.query(User.id).filter(User.role == role, User.is_active.is_(True)).all()
    return [row[0] for row in rows]


def notify_class(
    db: Session,
    class_id: int,
    *,
    title: str,
    message: str,
    notification_type: NotificationType,
    link: Optional[str] = None,
    commit: bool = True,
) -> int:
    return notify_users(
        db,
        class_user_ids(db, class_id),
        title=title,
        message=message,
        notification_type=notification_type,
        link=link,
        commit=commit,
    )


def unread_count(db: Session, user_id: int) -> int:
    return (
        db.query(Notification)
        .filter(Notification.user_id == user_id, Notification.is_read.is_(False))
        .count()
    )


def mark_read(db: Session, notification_ids: Sequence[int], user_id: int) -> int:
    updated = (
        db.query(Notification)
        .filter(Notification.user_id == user_id, Notification.id.in_(notification_ids))
        .update({Notification.is_read: True}, synchronize_session=False)
    )
    db.commit()
    return updated
