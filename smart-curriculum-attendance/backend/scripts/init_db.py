"""Create all database tables.

Usage:  python -m scripts.init_db
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sqlalchemy import text  # noqa: E402

from app.config import settings  # noqa: E402
from app.database import Base, SessionLocal, engine  # noqa: E402
from app.models import *  # noqa: E402,F401,F403
from app.services.settings_service import ensure_defaults  # noqa: E402


def main() -> None:
    print(f"Connecting to: {settings.DATABASE_URL.rsplit('@', 1)[-1]}")
    with engine.connect() as connection:
        connection.execute(text("SELECT 1"))
    print("Database connection OK")

    Base.metadata.create_all(bind=engine)
    print(f"Created/verified {len(Base.metadata.tables)} tables:")
    for name in sorted(Base.metadata.tables):
        print(f"  - {name}")

    db = SessionLocal()
    try:
        ensure_defaults(db)
        print("Default system settings ensured.")
    finally:
        db.close()


if __name__ == "__main__":
    main()
