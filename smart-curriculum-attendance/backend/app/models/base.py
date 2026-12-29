"""Shared enums and mixins for ORM models."""
import enum
from datetime import datetime

from sqlalchemy import DateTime, func
from sqlalchemy.orm import Mapped, mapped_column


class UserRole(str, enum.Enum):
    student = "student"
    faculty = "faculty"
    admin = "admin"


class AttendanceStatus(str, enum.Enum):
    present = "present"
    absent = "absent"
    late = "late"
    excused = "excused"


class ActivityType(str, enum.Enum):
    lecture = "lecture"
    laboratory = "laboratory"
    seminar = "seminar"
    workshop = "workshop"
    project = "project"
    assessment = "assessment"
    event = "event"
    other = "other"


class Priority(str, enum.Enum):
    low = "low"
    normal = "normal"
    high = "high"
    urgent = "urgent"


class NotificationType(str, enum.Enum):
    assignment = "assignment"
    activity = "activity"
    update = "update"
    attendance = "attendance"
    announcement = "announcement"
    system = "system"


class TimestampMixin:
    created_at: Mapped[datetime] = mapped_column(
        DateTime, server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, server_default=func.now(), onupdate=func.now(), nullable=False
    )
