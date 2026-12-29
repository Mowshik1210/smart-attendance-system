"""FastAPI application entrypoint: middleware, routers and error handling."""
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError, SQLAlchemyError

from app.config import settings
from app.database import Base, SessionLocal, engine
from app.models import *  # noqa: F401,F403  (registers all tables on the metadata)
from app.routers import (
    activities,
    admin,
    assignments,
    attendance,
    auth,
    faculty,
    notifications,
    reference,
    reports,
    students,
    updates,
)
from app.services.settings_service import ensure_defaults

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
logger = logging.getLogger("scaa")

DESCRIPTION = """
REST API for the **Smart Curriculum Activity and Attendance App**.

* **Authentication** — JWT bearer tokens; the role comes from the stored account.
* **Student** — own attendance, assignments, activities, updates, notifications.
* **Faculty** — assigned classes/subjects, attendance marking, content, reports.
* **Admin** — institution management, analytics, audit log and settings.

Authorise once with `POST /api/auth/login`, then click **Authorize** and paste the
`access_token` to try the protected endpoints.
"""

@asynccontextmanager
async def lifespan(_: FastAPI):
    """Create tables when missing and make sure default settings exist."""
    settings.validate_for_production()
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        ensure_defaults(db)
    finally:
        db.close()
    logger.info(
        "Started %s v%s (%s)", settings.APP_NAME, settings.APP_VERSION, settings.ENVIRONMENT
    )
    yield


app = FastAPI(
    lifespan=lifespan,
    title=settings.APP_NAME,
    description=DESCRIPTION,
    version=settings.APP_VERSION,
    docs_url="/docs",
    redoc_url="/redoc",
    openapi_url="/openapi.json",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_origin_regex=r"https://.*\.e2b\.app",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Content-Disposition"],
)


@app.exception_handler(RequestValidationError)
async def validation_error_handler(request: Request, exc: RequestValidationError):
    """Return field-level messages the frontend can display next to inputs."""
    errors = [
        {
            "field": ".".join(str(part) for part in error.get("loc", []) if part != "body"),
            "message": error.get("msg", "Invalid value"),
        }
        for error in exc.errors()
    ]
    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        content={"detail": "Please correct the highlighted fields.", "errors": errors},
    )


@app.exception_handler(IntegrityError)
async def integrity_error_handler(request: Request, exc: IntegrityError):
    logger.warning("Integrity error on %s: %s", request.url.path, exc)
    return JSONResponse(
        status_code=status.HTTP_409_CONFLICT,
        content={"detail": "This record conflicts with existing data."},
    )


@app.exception_handler(SQLAlchemyError)
async def database_error_handler(request: Request, exc: SQLAlchemyError):
    # Full detail to the server log, a safe message to the client.
    logger.error("Database error on %s: %s", request.url.path, exc, exc_info=True)
    return JSONResponse(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        content={"detail": "The database is temporarily unavailable. Please try again."},
    )


@app.exception_handler(Exception)
async def unhandled_error_handler(request: Request, exc: Exception):
    logger.error("Unhandled error on %s: %s", request.url.path, exc, exc_info=True)
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={"detail": "Something went wrong. Please try again."},
    )


@app.get("/api/health", tags=["System"], summary="Service and database health")
def health():
    database_ok = True
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
    except SQLAlchemyError:
        database_ok = False
    return {
        "status": "ok" if database_ok else "degraded",
        "database": "connected" if database_ok else "unavailable",
        "version": settings.APP_VERSION,
    }


@app.get("/", tags=["System"], include_in_schema=False)
def root():
    return {
        "name": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "docs": "/docs",
        "health": "/api/health",
    }


for module in (
    auth, students, faculty, attendance, assignments,
    activities, updates, notifications, reports, admin, reference,
):
    app.include_router(module.router)
