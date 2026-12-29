"""ORM model exports — importing this package registers all tables."""
from app.models.academics import (
    AcademicUpdate,
    Assignment,
    AuditLog,
    CurriculumActivity,
    Notification,
    SystemSetting,
)
from app.models.attendance import AttendanceRecord, AttendanceSession
from app.models.base import (
    ActivityType,
    AttendanceStatus,
    NotificationType,
    Priority,
    UserRole,
)
from app.models.organization import (
    AcademicYear,
    Department,
    Faculty,
    FacultySubject,
    SchoolClass,
    Student,
    Subject,
    User,
)

__all__ = [
    "AcademicUpdate", "AcademicYear", "ActivityType", "Assignment", "AttendanceRecord",
    "AttendanceSession", "AttendanceStatus", "AuditLog", "CurriculumActivity",
    "Department", "Faculty", "FacultySubject", "Notification", "NotificationType",
    "Priority", "SchoolClass", "Student", "Subject", "SystemSetting", "User", "UserRole",
]
