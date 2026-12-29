"""Runtime system settings (attendance thresholds etc.) stored in the database."""
from typing import Dict

from sqlalchemy.orm import Session

from app.config import settings
from app.models import SystemSetting

DEFAULT_SETTINGS: Dict[str, tuple] = {
    "attendance_safe_threshold": (
        str(settings.ATTENDANCE_SAFE_THRESHOLD),
        "Attendance percentage at or above which a student is SAFE",
    ),
    "attendance_warning_threshold": (
        str(settings.ATTENDANCE_WARNING_THRESHOLD),
        "Attendance percentage at or above which a student is WARNING (below is CRITICAL)",
    ),
    "attendance_excused_ignored": (
        "true" if settings.ATTENDANCE_EXCUSED_IGNORED else "false",
        "When true, excused periods are excluded from the attendance denominator",
    ),
    "attendance_late_counts_present": (
        "true" if settings.ATTENDANCE_LATE_COUNTS_PRESENT else "false",
        "When true, a 'late' record counts as attended",
    ),
    "institution_name": ("Smart Campus Institute of Technology", "Institution display name"),
}


def ensure_defaults(db: Session) -> None:
    existing = {s.setting_key for s in db.query(SystemSetting).all()}
    created = False
    for key, (value, description) in DEFAULT_SETTINGS.items():
        if key not in existing:
            db.add(SystemSetting(setting_key=key, setting_value=value, description=description))
            created = True
    if created:
        db.commit()


def get_settings_map(db: Session) -> Dict[str, str]:
    return {s.setting_key: s.setting_value for s in db.query(SystemSetting).all()}


def _as_float(raw: str, fallback: float) -> float:
    try:
        return float(raw)
    except (TypeError, ValueError):
        return fallback


def _as_bool(raw: str, fallback: bool) -> bool:
    if raw is None:
        return fallback
    return str(raw).strip().lower() in {"1", "true", "yes", "on"}


def get_attendance_rules(db: Session) -> Dict[str, object]:
    """Single source of truth for attendance thresholds and counting rules."""
    values = get_settings_map(db)
    return {
        "safe": _as_float(
            values.get("attendance_safe_threshold"), settings.ATTENDANCE_SAFE_THRESHOLD
        ),
        "warning": _as_float(
            values.get("attendance_warning_threshold"), settings.ATTENDANCE_WARNING_THRESHOLD
        ),
        "excused_ignored": _as_bool(
            values.get("attendance_excused_ignored"), settings.ATTENDANCE_EXCUSED_IGNORED
        ),
        "late_counts_present": _as_bool(
            values.get("attendance_late_counts_present"),
            settings.ATTENDANCE_LATE_COUNTS_PRESENT,
        ),
    }
