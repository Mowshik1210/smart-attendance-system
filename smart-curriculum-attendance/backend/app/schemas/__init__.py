"""Pydantic schemas — request/response contracts for the API."""
from datetime import date, datetime, time
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.models.base import (
    ActivityType,
    AttendanceStatus,
    NotificationType,
    Priority,
    UserRole,
)
from app.schemas.types import EmailStr


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# --------------------------------------------------------------------------- auth
class LoginRequest(BaseModel):
    identifier: str = Field(..., min_length=3, max_length=160, description="Email or username")
    password: str = Field(..., min_length=4, max_length=128)


class UserOut(ORMModel):
    id: int
    username: str
    email: EmailStr
    role: UserRole
    full_name: str
    phone: Optional[str] = None
    profile_image: Optional[str] = None
    is_active: bool


class ProfileOut(BaseModel):
    """Authenticated identity plus role-specific context."""
    user: UserOut
    student: Optional["StudentOut"] = None
    faculty: Optional["FacultyOut"] = None


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in_minutes: int
    user: UserOut


class PasswordChangeRequest(BaseModel):
    current_password: str = Field(..., min_length=4)
    new_password: str = Field(..., min_length=8, max_length=128)


# ------------------------------------------------------------------- organization
class DepartmentBase(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    code: str = Field(..., min_length=1, max_length=16)
    description: Optional[str] = None


class DepartmentCreate(DepartmentBase):
    pass


class DepartmentOut(ORMModel, DepartmentBase):
    id: int


class AcademicYearBase(BaseModel):
    name: str = Field(..., min_length=4, max_length=32)
    start_date: date
    end_date: date
    is_current: bool = False

    @field_validator("end_date")
    @classmethod
    def _end_after_start(cls, v: date, info):
        start = info.data.get("start_date")
        if start and v <= start:
            raise ValueError("end_date must be after start_date")
        return v


class AcademicYearCreate(AcademicYearBase):
    pass


class AcademicYearOut(ORMModel, AcademicYearBase):
    id: int


class ClassBase(BaseModel):
    department_id: int
    academic_year_id: int
    year: str = Field(..., max_length=8)
    section: str = Field(..., max_length=4)
    semester: int = Field(..., ge=1, le=10)


class ClassCreate(ClassBase):
    pass


class ClassOut(ORMModel):
    id: int
    department_id: int
    academic_year_id: int
    year: str
    section: str
    semester: int
    class_name: str
    department_name: Optional[str] = None
    student_count: Optional[int] = None


class SubjectBase(BaseModel):
    subject_code: str = Field(..., min_length=2, max_length=24)
    subject_name: str = Field(..., min_length=2, max_length=120)
    credits: int = Field(3, ge=0, le=12)
    semester: int = Field(..., ge=1, le=10)
    department_id: Optional[int] = None
    is_active: bool = True


class SubjectCreate(SubjectBase):
    pass


class SubjectUpdate(BaseModel):
    subject_name: Optional[str] = None
    credits: Optional[int] = Field(None, ge=0, le=12)
    semester: Optional[int] = Field(None, ge=1, le=10)
    department_id: Optional[int] = None
    is_active: Optional[bool] = None


class SubjectOut(ORMModel, SubjectBase):
    id: int
    department_name: Optional[str] = None


class StudentOut(ORMModel):
    id: int
    user_id: int
    roll_number: str
    register_number: str
    class_id: Optional[int] = None
    department_id: Optional[int] = None
    admission_year: Optional[int] = None
    full_name: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    is_active: Optional[bool] = None
    class_name: Optional[str] = None
    department_name: Optional[str] = None


class StudentCreate(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=160)
    email: EmailStr
    username: Optional[str] = Field(None, max_length=64)
    password: str = Field(..., min_length=8, max_length=128)
    phone: Optional[str] = Field(None, max_length=20)
    roll_number: str = Field(..., min_length=1, max_length=32)
    register_number: str = Field(..., min_length=1, max_length=32)
    class_id: Optional[int] = None
    department_id: Optional[int] = None
    academic_year_id: Optional[int] = None
    admission_year: Optional[int] = Field(None, ge=1990, le=2100)


class StudentUpdate(BaseModel):
    full_name: Optional[str] = None
    email: Optional[EmailStr] = None
    phone: Optional[str] = None
    roll_number: Optional[str] = None
    register_number: Optional[str] = None
    class_id: Optional[int] = None
    department_id: Optional[int] = None
    is_active: Optional[bool] = None


class FacultyOut(ORMModel):
    id: int
    user_id: int
    employee_id: str
    department_id: Optional[int] = None
    designation: Optional[str] = None
    full_name: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    is_active: Optional[bool] = None
    department_name: Optional[str] = None


class FacultyCreate(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=160)
    email: EmailStr
    username: Optional[str] = Field(None, max_length=64)
    password: str = Field(..., min_length=8, max_length=128)
    phone: Optional[str] = Field(None, max_length=20)
    employee_id: str = Field(..., min_length=1, max_length=32)
    department_id: Optional[int] = None
    designation: Optional[str] = Field(None, max_length=80)


class FacultyUpdate(BaseModel):
    full_name: Optional[str] = None
    email: Optional[EmailStr] = None
    phone: Optional[str] = None
    department_id: Optional[int] = None
    designation: Optional[str] = None
    is_active: Optional[bool] = None


class FacultyAssignmentCreate(BaseModel):
    faculty_id: int
    subject_id: int
    class_id: int
    academic_year_id: Optional[int] = None


class FacultyAssignmentOut(ORMModel):
    id: int
    faculty_id: int
    subject_id: int
    class_id: int
    academic_year_id: int
    faculty_name: Optional[str] = None
    subject_name: Optional[str] = None
    subject_code: Optional[str] = None
    class_name: Optional[str] = None


# --------------------------------------------------------------------- attendance
class AttendanceSessionCreate(BaseModel):
    subject_id: int
    class_id: int
    session_date: date
    start_time: time
    end_time: time
    topic: Optional[str] = Field(None, max_length=255)

    @field_validator("session_date")
    @classmethod
    def _not_future(cls, v: date):
        if v > date.today():
            raise ValueError("session_date cannot be in the future")
        return v

    @field_validator("end_time")
    @classmethod
    def _end_after_start(cls, v: time, info):
        start = info.data.get("start_time")
        if start and v <= start:
            raise ValueError("end_time must be after start_time")
        return v


class AttendanceSessionOut(ORMModel):
    id: int
    subject_id: int
    class_id: int
    faculty_id: int
    session_date: date
    start_time: time
    end_time: time
    topic: Optional[str] = None
    created_at: Optional[datetime] = None
    subject_name: Optional[str] = None
    subject_code: Optional[str] = None
    class_name: Optional[str] = None
    faculty_name: Optional[str] = None
    marked_count: Optional[int] = None
    present_count: Optional[int] = None
    absent_count: Optional[int] = None
    late_count: Optional[int] = None
    excused_count: Optional[int] = None
    total_students: Optional[int] = None


class AttendanceEntry(BaseModel):
    student_id: int
    status: AttendanceStatus


class AttendanceBulkCreate(BaseModel):
    session_id: int
    records: List[AttendanceEntry] = Field(..., min_length=1)


class AttendanceRecordOut(ORMModel):
    id: int
    session_id: int
    student_id: int
    status: AttendanceStatus
    marked_at: Optional[datetime] = None
    marked_by: Optional[int] = None
    roll_number: Optional[str] = None
    student_name: Optional[str] = None


class AttendanceRecordUpdate(BaseModel):
    status: AttendanceStatus
    reason: Optional[str] = Field(None, max_length=255)


class SessionRosterStudent(BaseModel):
    student_id: int
    roll_number: str
    register_number: str
    full_name: str
    status: Optional[AttendanceStatus] = None


class SessionRoster(BaseModel):
    session: AttendanceSessionOut
    students: List[SessionRosterStudent]


class SubjectAttendanceSummary(BaseModel):
    subject_id: int
    subject_code: str
    subject_name: str
    total: int
    present: int
    absent: int
    late: int
    excused: int
    percentage: float
    status: str


class AttendanceOverview(BaseModel):
    total: int
    present: int
    absent: int
    late: int
    excused: int
    percentage: float
    status: str
    subjects: List[SubjectAttendanceSummary]
    thresholds: dict


class AttendanceHistoryItem(BaseModel):
    session_id: int
    session_date: date
    start_time: time
    end_time: time
    subject_id: int
    subject_code: str
    subject_name: str
    topic: Optional[str] = None
    status: AttendanceStatus
    faculty_name: Optional[str] = None


# -------------------------------------------------------------------- assignments
class AssignmentBase(BaseModel):
    subject_id: int
    class_id: int
    title: str = Field(..., min_length=3, max_length=200)
    description: Optional[str] = None
    due_date: date
    attachment_url: Optional[str] = Field(None, max_length=500)


class AssignmentCreate(AssignmentBase):
    pass


class AssignmentUpdate(BaseModel):
    title: Optional[str] = Field(None, min_length=3, max_length=200)
    description: Optional[str] = None
    due_date: Optional[date] = None
    attachment_url: Optional[str] = None


class AssignmentOut(ORMModel):
    id: int
    subject_id: int
    class_id: int
    faculty_id: int
    title: str
    description: Optional[str] = None
    due_date: date
    attachment_url: Optional[str] = None
    created_at: Optional[datetime] = None
    subject_name: Optional[str] = None
    subject_code: Optional[str] = None
    class_name: Optional[str] = None
    faculty_name: Optional[str] = None
    status: Optional[str] = None
    days_remaining: Optional[int] = None


# --------------------------------------------------------------------- activities
class ActivityBase(BaseModel):
    subject_id: int
    class_id: int
    title: str = Field(..., min_length=3, max_length=200)
    description: Optional[str] = None
    activity_type: ActivityType = ActivityType.lecture
    activity_date: date


class ActivityCreate(ActivityBase):
    pass


class ActivityUpdate(BaseModel):
    title: Optional[str] = Field(None, min_length=3, max_length=200)
    description: Optional[str] = None
    activity_type: Optional[ActivityType] = None
    activity_date: Optional[date] = None


class ActivityOut(ORMModel):
    id: int
    subject_id: int
    class_id: int
    faculty_id: int
    title: str
    description: Optional[str] = None
    activity_type: ActivityType
    activity_date: date
    created_at: Optional[datetime] = None
    subject_name: Optional[str] = None
    class_name: Optional[str] = None
    faculty_name: Optional[str] = None


# ------------------------------------------------------------------------ updates
class UpdateCreate(BaseModel):
    title: str = Field(..., min_length=3, max_length=200)
    content: str = Field(..., min_length=3)
    target_class_id: Optional[int] = None
    target_department_id: Optional[int] = None
    expires_at: Optional[datetime] = None
    priority: Priority = Priority.normal


class UpdateOut(ORMModel):
    id: int
    title: str
    content: str
    created_by: int
    target_class_id: Optional[int] = None
    target_department_id: Optional[int] = None
    published_at: datetime
    expires_at: Optional[datetime] = None
    priority: Priority
    author_name: Optional[str] = None
    target_label: Optional[str] = None


# ------------------------------------------------------------------ notifications
class NotificationOut(ORMModel):
    id: int
    user_id: int
    title: str
    message: str
    notification_type: NotificationType
    link: Optional[str] = None
    is_read: bool
    created_at: datetime


class NotificationCreate(BaseModel):
    title: str = Field(..., min_length=2, max_length=200)
    message: str = Field(..., min_length=2)
    notification_type: NotificationType = NotificationType.announcement
    user_ids: Optional[List[int]] = None
    class_id: Optional[int] = None
    role: Optional[UserRole] = None


# ------------------------------------------------------------------------ reports
class ClassReportRow(BaseModel):
    student_id: int
    roll_number: str
    student_name: str
    total: int
    present: int
    absent: int
    late: int
    excused: int
    percentage: float
    status: str


class ClassReport(BaseModel):
    class_id: int
    class_name: str
    subject_id: Optional[int] = None
    subject_name: Optional[str] = None
    from_date: Optional[date] = None
    to_date: Optional[date] = None
    total_sessions: int
    average_percentage: float
    rows: List[ClassReportRow]


class AuditLogOut(ORMModel):
    id: int
    user_id: Optional[int] = None
    action: str
    entity_type: str
    entity_id: Optional[int] = None
    description: Optional[str] = None
    created_at: datetime
    ip_address: Optional[str] = None
    user_name: Optional[str] = None


class SettingOut(ORMModel):
    id: int
    setting_key: str
    setting_value: str
    description: Optional[str] = None


class SettingUpdate(BaseModel):
    setting_value: str = Field(..., max_length=255)


class MessageResponse(BaseModel):
    message: str
    detail: Optional[str] = None


ProfileOut.model_rebuild()
