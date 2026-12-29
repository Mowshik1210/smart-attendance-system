"""Application configuration loaded from environment variables."""
from functools import lru_cache
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """All runtime configuration. Never hard-code secrets in source."""

    model_config = SettingsConfigDict(
        env_file=".env", env_file_encoding="utf-8", extra="ignore"
    )

    # --- Application ---
    APP_NAME: str = "Smart Curriculum Activity & Attendance API"
    APP_VERSION: str = "1.0.0"
    ENVIRONMENT: str = "development"
    DEBUG: bool = True

    # --- Database ---
    # Real credentials belong in .env, never in source control.
    DATABASE_URL: str = "mysql+pymysql://user:password@127.0.0.1:3306/smart_curriculum"
    DB_ECHO: bool = False

    # --- Security ---
    # Placeholder only: the application refuses to start in production with it.
    SECRET_KEY: str = "insecure-development-key-change-me"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 480

    # --- CORS ---
    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"

    # --- Attendance business rules (configurable, not hard-coded in frontend) ---
    ATTENDANCE_SAFE_THRESHOLD: float = 75.0
    ATTENDANCE_WARNING_THRESHOLD: float = 65.0
    # When True, 'excused' periods are removed from the denominator entirely.
    ATTENDANCE_EXCUSED_IGNORED: bool = True
    # 'late' counts as attended.
    ATTENDANCE_LATE_COUNTS_PRESENT: bool = True

    @property
    def cors_origin_list(self) -> List[str]:
        raw = (self.CORS_ORIGINS or "").strip()
        if raw == "*":
            return ["*"]
        return [origin.strip() for origin in raw.split(",") if origin.strip()]

    @property
    def is_production(self) -> bool:
        return self.ENVIRONMENT.strip().lower() in {"production", "prod"}

    def validate_for_production(self) -> None:
        """Refuse to run in production with development placeholders."""
        if not self.is_production:
            return
        problems = []
        if self.SECRET_KEY == "insecure-development-key-change-me":
            problems.append("SECRET_KEY must be set to a strong random value")
        if len(self.SECRET_KEY) < 32:
            problems.append("SECRET_KEY must be at least 32 characters")
        if "password@" in self.DATABASE_URL:
            problems.append("DATABASE_URL still contains the placeholder credentials")
        if "*" in self.cors_origin_list:
            problems.append("CORS_ORIGINS must list explicit origins, not '*'")
        if problems:
            raise RuntimeError(
                "Unsafe production configuration: " + "; ".join(problems)
            )



@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
