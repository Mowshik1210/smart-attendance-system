# Backend — Smart Curriculum Activity and Attendance API

FastAPI + SQLAlchemy + MySQL. See the [project README](../README.md) for the
full picture; this file covers backend-specific work.

## Quick start

```bash
python -m venv .venv
source .venv/bin/activate            # Windows: .venv\Scripts\activate
pip install -r requirements.txt

cp .env.example .env                 # then edit DATABASE_URL and SECRET_KEY

python -m scripts.init_db            # create the 16 tables
python -m scripts.seed_data --reset  # load the demo dataset

uvicorn app.main:app --reload --port 8000
```

* API: <http://localhost:8000>
* Swagger UI: <http://localhost:8000/docs>
* Health: <http://localhost:8000/api/health>

## Environment variables

| Variable | Purpose | Example |
|----------|---------|---------|
| `DATABASE_URL` | SQLAlchemy MySQL URL | `mysql+pymysql://scaa:pass@127.0.0.1:3306/smart_curriculum` |
| `SECRET_KEY` | JWT signing secret — **must** be changed for production | `python -c "import secrets; print(secrets.token_urlsafe(48))"` |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | Token lifetime | `480` |
| `CORS_ORIGINS` | Comma-separated allowed origins | `http://localhost:5173` |
| `ATTENDANCE_SAFE_THRESHOLD` | Initial SAFE boundary | `75` |
| `ATTENDANCE_WARNING_THRESHOLD` | Initial WARNING boundary | `65` |
| `ATTENDANCE_EXCUSED_IGNORED` | Exclude excused from the total | `true` |
| `ATTENDANCE_LATE_COUNTS_PRESENT` | Late counts as attended | `true` |
| `DB_ECHO` | Log every SQL statement | `false` |

The four attendance variables seed `system_settings` on first run. After that
the database values win, and an administrator can edit them at runtime.

## Layout

```
app/
├── main.py           App creation, CORS, exception handlers, health, routers
├── config.py         Pydantic Settings (environment driven)
├── database.py       Engine, SessionLocal, Base, get_db dependency
├── models/           SQLAlchemy models — base, organization, attendance, academics
├── schemas/          Pydantic request/response models, custom EmailStr
├── routers/          auth, students, faculty, attendance, assignments, activities,
│                     updates, notifications, reports, admin, reference
├── services/         attendance_service, notification_service, audit_service,
│                     settings_service
├── dependencies/     auth.py — get_current_user, RoleChecker, client_ip
└── utils/            security.py (bcrypt + JWT), serializers.py
scripts/              init_db.py, seed_data.py
tests/                conftest.py + 5 test modules
```

## Scripts

```bash
python -m scripts.init_db              # create/verify tables, seed default settings
python -m scripts.seed_data            # seed only if the database is empty
python -m scripts.seed_data --reset    # drop everything and rebuild the demo
```

## Testing

```bash
mysql -u root -p -e "CREATE DATABASE smart_curriculum_test CHARACTER SET utf8mb4;
GRANT ALL PRIVILEGES ON smart_curriculum_test.* TO 'scaa'@'localhost';"

pytest            # 73 tests
pytest -v
pytest -k attendance
TEST_DATABASE_URL=mysql+pymysql://user:pass@host/db pytest
```

Tests run against real MySQL so database constraints are genuinely verified.
The schema is created once per session and dropped afterwards.

## Adding an endpoint

1. Add or extend a Pydantic schema in `app/schemas/__init__.py`.
2. Put reusable logic in `app/services/`, not in the router.
3. Create the route in the matching `app/routers/` module, declaring a role
   dependency (`require_faculty_or_admin`, `require_admin`, …).
4. Enforce ownership for faculty with `attendance_service.faculty_teaches(...)`.
5. Call `record_audit(...)` for anything sensitive and commit once.
6. Add tests to `tests/`.

## Production notes

* Set `ENVIRONMENT=production`, `DEBUG=false` and a strong `SECRET_KEY`.
* Restrict `CORS_ORIGINS` to the deployed frontend origin.
* Run behind a process manager:
  `uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 4`
  (or Gunicorn with `uvicorn.workers.UvicornWorker`).
* Terminate TLS at a reverse proxy and monitor `GET /api/health`.
* Use a dedicated MySQL user with privileges limited to the application schema.
