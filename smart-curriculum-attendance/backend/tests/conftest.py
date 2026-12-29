"""Pytest fixtures.

The tests run against a real MySQL database (`smart_curriculum_test` by default)
so that constraints, enums and unique indexes behave exactly as in production.
Override with the TEST_DATABASE_URL environment variable.
"""
import os
import sys
from datetime import date, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

# Point the application at the test database *before* app.config is imported.
os.environ["DATABASE_URL"] = os.environ.get(
    "TEST_DATABASE_URL",
    "mysql+pymysql://scaa:scaa_dev_password@127.0.0.1:3306/smart_curriculum_test",
)
os.environ["SECRET_KEY"] = "test-secret-key-not-for-production"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.database import Base, SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.models import (  # noqa: E402
    AcademicYear,
    Department,
    Faculty,
    FacultySubject,
    SchoolClass,
    Student,
    Subject,
    User,
    UserRole,
)
from app.services.settings_service import ensure_defaults  # noqa: E402
from app.utils.security import hash_password  # noqa: E402

PASSWORD = "TestPass@123"


@pytest.fixture(scope="session", autouse=True)
def database():
    """Build a clean schema once per test session."""
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)


@pytest.fixture(scope="session")
def seeded(database):
    """Minimal but realistic fixture data shared by the whole test session."""
    db = SessionLocal()
    ensure_defaults(db)

    department = Department(name="Electrical and Electronics", code="EEE")
    other_department = Department(name="Computer Science", code="CSE")
    db.add_all([department, other_department])
    db.flush()

    year = AcademicYear(
        name="2025-2026", start_date=date(2025, 7, 1), end_date=date(2026, 4, 30), is_current=True
    )
    db.add(year)
    db.flush()

    class_a = SchoolClass(
        department_id=department.id, academic_year_id=year.id,
        year="II", section="A", semester=3, class_name="EEE II A",
    )
    class_b = SchoolClass(
        department_id=department.id, academic_year_id=year.id,
        year="II", section="B", semester=3, class_name="EEE II B",
    )
    db.add_all([class_a, class_b])
    db.flush()

    subject = Subject(
        subject_code="EE23301", subject_name="Digital Electronics",
        credits=4, semester=3, department_id=department.id,
    )
    unassigned_subject = Subject(
        subject_code="EE23302", subject_name="Electrical Machines",
        credits=4, semester=3, department_id=department.id,
    )
    db.add_all([subject, unassigned_subject])
    db.flush()

    admin_user = User(
        username="admin", email="admin@test.local", password_hash=hash_password(PASSWORD),
        role=UserRole.admin, full_name="Test Administrator",
    )
    faculty_user = User(
        username="faculty", email="faculty@test.local", password_hash=hash_password(PASSWORD),
        role=UserRole.faculty, full_name="Test Faculty",
    )
    other_faculty_user = User(
        username="faculty2", email="faculty2@test.local", password_hash=hash_password(PASSWORD),
        role=UserRole.faculty, full_name="Other Faculty",
    )
    db.add_all([admin_user, faculty_user, other_faculty_user])
    db.flush()

    faculty = Faculty(user_id=faculty_user.id, employee_id="EMP001", department_id=department.id)
    other_faculty = Faculty(
        user_id=other_faculty_user.id, employee_id="EMP002", department_id=department.id
    )
    db.add_all([faculty, other_faculty])
    db.flush()

    db.add(
        FacultySubject(
            faculty_id=faculty.id, subject_id=subject.id,
            class_id=class_a.id, academic_year_id=year.id,
        )
    )

    students = []
    for index in range(1, 4):
        account = User(
            username=f"student{index}", email=f"student{index}@test.local",
            password_hash=hash_password(PASSWORD), role=UserRole.student,
            full_name=f"Student {index}",
        )
        db.add(account)
        db.flush()
        student = Student(
            user_id=account.id, roll_number=f"22EEEA00{index}",
            register_number=f"7178250{index}", class_id=class_a.id,
            department_id=department.id, academic_year_id=year.id, admission_year=2025,
        )
        db.add(student)
        students.append(student)

    # A student in another class, used for authorization tests.
    outsider_user = User(
        username="outsider", email="outsider@test.local", password_hash=hash_password(PASSWORD),
        role=UserRole.student, full_name="Outsider Student",
    )
    db.add(outsider_user)
    db.flush()
    outsider = Student(
        user_id=outsider_user.id, roll_number="22EEEB001", register_number="71782599",
        class_id=class_b.id, department_id=department.id, academic_year_id=year.id,
    )
    db.add(outsider)

    db.commit()

    context = {
        "department_id": department.id,
        "other_department_id": other_department.id,
        "academic_year_id": year.id,
        "class_id": class_a.id,
        "other_class_id": class_b.id,
        "subject_id": subject.id,
        "unassigned_subject_id": unassigned_subject.id,
        "faculty_id": faculty.id,
        "other_faculty_id": other_faculty.id,
        "student_ids": [student.id for student in students],
        "student_user_ids": [student.user_id for student in students],
        "outsider_student_id": outsider.id,
    }
    db.close()
    return context


@pytest.fixture(scope="session")
def client(seeded):
    with TestClient(app) as test_client:
        yield test_client


def _token(client, identifier):
    response = client.post(
        "/api/auth/login", json={"identifier": identifier, "password": PASSWORD}
    )
    assert response.status_code == 200, response.text
    return response.json()["access_token"]


@pytest.fixture(scope="session")
def admin_headers(client):
    return {"Authorization": f"Bearer {_token(client, 'admin@test.local')}"}


@pytest.fixture(scope="session")
def faculty_headers(client):
    return {"Authorization": f"Bearer {_token(client, 'faculty@test.local')}"}


@pytest.fixture(scope="session")
def other_faculty_headers(client):
    return {"Authorization": f"Bearer {_token(client, 'faculty2@test.local')}"}


@pytest.fixture(scope="session")
def student_headers(client):
    return {"Authorization": f"Bearer {_token(client, 'student1@test.local')}"}


@pytest.fixture(scope="session")
def session_id(client, faculty_headers, seeded):
    """One attendance session reused by the attendance tests."""
    response = client.post(
        "/api/attendance/sessions",
        headers=faculty_headers,
        json={
            "subject_id": seeded["subject_id"],
            "class_id": seeded["class_id"],
            "session_date": str(date.today() - timedelta(days=1)),
            "start_time": "09:00:00",
            "end_time": "09:50:00",
            "topic": "Logic gates",
        },
    )
    assert response.status_code == 201, response.text
    return response.json()["id"]
