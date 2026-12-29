"""Authentication routes: login, current profile, logout, password change."""
from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.dependencies.auth import client_ip, get_current_user
from app.models import Department, Faculty, SchoolClass, Student, User
from app.schemas import (
    FacultyOut,
    LoginRequest,
    MessageResponse,
    PasswordChangeRequest,
    ProfileOut,
    StudentOut,
    TokenResponse,
    UserOut,
)
from app.services.audit_service import record_audit
from app.utils.security import create_access_token, hash_password, verify_password

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


def build_profile(db: Session, user: User) -> ProfileOut:
    """Attach role-specific context (student/faculty record) to the user."""
    profile = ProfileOut(user=UserOut.model_validate(user))

    if user.role.value == "student":
        student = db.query(Student).filter(Student.user_id == user.id).first()
        if student:
            data = {
                **{
                    key: getattr(student, key)
                    for key in (
                        "id", "user_id", "roll_number", "register_number",
                        "class_id", "department_id", "admission_year",
                    )
                },
                "full_name": user.full_name,
                "email": user.email,
                "phone": user.phone,
                "is_active": user.is_active,
            }
            if student.class_id:
                school_class = db.get(SchoolClass, student.class_id)
                data["class_name"] = school_class.class_name if school_class else None
            if student.department_id:
                department = db.get(Department, student.department_id)
                data["department_name"] = department.name if department else None
            profile.student = StudentOut.model_validate(data)

    elif user.role.value == "faculty":
        faculty = db.query(Faculty).filter(Faculty.user_id == user.id).first()
        if faculty:
            data = {
                **{
                    key: getattr(faculty, key)
                    for key in ("id", "user_id", "employee_id", "department_id", "designation")
                },
                "full_name": user.full_name,
                "email": user.email,
                "phone": user.phone,
                "is_active": user.is_active,
            }
            if faculty.department_id:
                department = db.get(Department, faculty.department_id)
                data["department_name"] = department.name if department else None
            profile.faculty = FacultyOut.model_validate(data)

    return profile


@router.post("/login", response_model=TokenResponse, summary="Authenticate and receive a JWT")
def login(payload: LoginRequest, request: Request, db: Session = Depends(get_db)):
    """Accepts an email **or** username with a password.

    The role is derived from the stored account — clients cannot choose a role.
    """
    identifier = payload.identifier.strip().lower()
    user = (
        db.query(User)
        .filter(or_(func.lower(User.email) == identifier,
            func.lower(User.username) == identifier,))
        .first()
    )

    if user is None or not verify_password(payload.password, user.password_hash):
        # Identical message for unknown user and wrong password (no user enumeration).
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email/username or password.",
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account has been deactivated. Contact the administrator.",
        )

    token = create_access_token(subject=str(user.id), role=user.role.value)
    record_audit(
        db,
        user_id=user.id,
        action="login",
        entity_type="user",
        entity_id=user.id,
        description=f"{user.role.value} '{user.username}' signed in",
        ip_address=client_ip(request),
        commit=True,
    )
    return TokenResponse(
        access_token=token,
        expires_in_minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES,
        user=UserOut.model_validate(user),
    )


@router.get("/me", response_model=ProfileOut, summary="Current authenticated profile")
def me(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return build_profile(db, user)


@router.post("/logout", response_model=MessageResponse, summary="Log out")
def logout(
    request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)
):
    """Stateless JWT logout: audited server-side, token discarded client-side."""
    record_audit(
        db,
        user_id=user.id,
        action="logout",
        entity_type="user",
        entity_id=user.id,
        description=f"{user.username} signed out",
        ip_address=client_ip(request),
        commit=True,
    )
    return MessageResponse(message="Signed out successfully.")


@router.post("/change-password", response_model=MessageResponse, summary="Change own password")
def change_password(
    payload: PasswordChangeRequest,
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not verify_password(payload.current_password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Your current password is incorrect.",
        )
    user.password_hash = hash_password(payload.new_password)
    record_audit(
        db,
        user_id=user.id,
        action="password_change",
        entity_type="user",
        entity_id=user.id,
        description="Password updated",
        ip_address=client_ip(request),
    )
    db.commit()
    return MessageResponse(message="Password updated successfully.")
