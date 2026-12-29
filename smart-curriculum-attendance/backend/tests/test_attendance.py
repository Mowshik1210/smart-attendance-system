"""Attendance sessions, marking, duplicate prevention and percentage maths."""
from datetime import date, timedelta

import pytest

from app.database import SessionLocal
from app.models import AttendanceRecord, AuditLog
from app.services.attendance_service import AttendanceTally, classify

RULES = {"safe": 75.0, "warning": 65.0, "excused_ignored": True, "late_counts_present": True}


# --------------------------------------------------------------- pure functions
def test_percentage_matches_specification_example():
    """Spec example: total 20, present 17, absent 3 => 85%."""
    tally = AttendanceTally(total_records=20, present=17, absent=3, rules=RULES)
    assert tally.applicable == 20
    assert tally.percentage == 85.0


def test_late_counts_as_attended():
    tally = AttendanceTally(total_records=10, present=7, absent=2, late=1, rules=RULES)
    assert tally.attended == 8
    assert tally.percentage == 80.0


def test_excused_is_excluded_from_the_denominator():
    tally = AttendanceTally(total_records=10, present=8, absent=1, excused=1, rules=RULES)
    assert tally.applicable == 9
    assert tally.percentage == pytest.approx(88.89, abs=0.01)


def test_zero_classes_does_not_divide_by_zero():
    assert AttendanceTally(rules=RULES).percentage == 0.0


@pytest.mark.parametrize(
    "percentage,expected",
    [(100.0, "safe"), (75.0, "safe"), (74.99, "warning"), (65.0, "warning"),
     (64.99, "critical"), (0.0, "critical")],
)
def test_status_thresholds(percentage, expected):
    assert classify(percentage, RULES) == expected


def test_status_with_no_data():
    assert classify(0.0, RULES, has_data=False) == "no_data"


# ------------------------------------------------------------------- API tests
def test_faculty_can_create_session(client, faculty_headers, seeded):
    response = client.post(
        "/api/attendance/sessions",
        headers=faculty_headers,
        json={
            "subject_id": seeded["subject_id"],
            "class_id": seeded["class_id"],
            "session_date": str(date.today() - timedelta(days=5)),
            "start_time": "14:00:00",
            "end_time": "14:50:00",
            "topic": "Counters",
        },
    )
    assert response.status_code == 201
    body = response.json()
    assert body["subject_name"] == "Digital Electronics"
    assert body["total_students"] == 3


def test_duplicate_session_is_rejected(client, faculty_headers, seeded, session_id):
    response = client.post(
        "/api/attendance/sessions",
        headers=faculty_headers,
        json={
            "subject_id": seeded["subject_id"],
            "class_id": seeded["class_id"],
            "session_date": str(date.today() - timedelta(days=1)),
            "start_time": "09:00:00",
            "end_time": "09:50:00",
        },
    )
    assert response.status_code == 409
    assert "already exists" in response.json()["detail"]


def test_future_session_date_is_rejected(client, faculty_headers, seeded):
    response = client.post(
        "/api/attendance/sessions",
        headers=faculty_headers,
        json={
            "subject_id": seeded["subject_id"],
            "class_id": seeded["class_id"],
            "session_date": str(date.today() + timedelta(days=3)),
            "start_time": "09:00:00",
            "end_time": "09:50:00",
        },
    )
    assert response.status_code == 422


def test_end_time_must_follow_start_time(client, faculty_headers, seeded):
    response = client.post(
        "/api/attendance/sessions",
        headers=faculty_headers,
        json={
            "subject_id": seeded["subject_id"],
            "class_id": seeded["class_id"],
            "session_date": str(date.today()),
            "start_time": "11:00:00",
            "end_time": "10:00:00",
        },
    )
    assert response.status_code == 422


def test_session_roster_lists_every_student(client, faculty_headers, session_id):
    response = client.get(f"/api/attendance/session/{session_id}", headers=faculty_headers)
    assert response.status_code == 200
    body = response.json()
    assert len(body["students"]) == 3
    assert {"student_id", "roll_number", "full_name", "status"} <= set(body["students"][0])


def test_marking_attendance_stores_records(client, faculty_headers, seeded, session_id):
    student_ids = seeded["student_ids"]
    response = client.post(
        "/api/attendance/records",
        headers=faculty_headers,
        json={
            "session_id": session_id,
            "records": [
                {"student_id": student_ids[0], "status": "present"},
                {"student_id": student_ids[1], "status": "absent"},
                {"student_id": student_ids[2], "status": "late"},
            ],
        },
    )
    assert response.status_code == 201
    assert "3 new record(s)" in response.json()["detail"]

    db = SessionLocal()
    stored = db.query(AttendanceRecord).filter(AttendanceRecord.session_id == session_id).count()
    db.close()
    assert stored == 3


def test_resaving_the_same_session_creates_no_duplicates(
    client, faculty_headers, seeded, session_id
):
    student_ids = seeded["student_ids"]
    response = client.post(
        "/api/attendance/records",
        headers=faculty_headers,
        json={
            "session_id": session_id,
            "records": [{"student_id": student_ids[0], "status": "present"}],
        },
    )
    assert response.status_code == 201

    db = SessionLocal()
    stored = (
        db.query(AttendanceRecord)
        .filter(
            AttendanceRecord.session_id == session_id,
            AttendanceRecord.student_id == student_ids[0],
        )
        .count()
    )
    db.close()
    assert stored == 1


def test_duplicate_students_in_one_request_are_rejected(
    client, faculty_headers, seeded, session_id
):
    student_id = seeded["student_ids"][0]
    response = client.post(
        "/api/attendance/records",
        headers=faculty_headers,
        json={
            "session_id": session_id,
            "records": [
                {"student_id": student_id, "status": "present"},
                {"student_id": student_id, "status": "absent"},
            ],
        },
    )
    assert response.status_code == 400


def test_student_from_another_class_is_rejected(client, faculty_headers, seeded, session_id):
    response = client.post(
        "/api/attendance/records",
        headers=faculty_headers,
        json={
            "session_id": session_id,
            "records": [{"student_id": seeded["outsider_student_id"], "status": "present"}],
        },
    )
    assert response.status_code == 400


def test_student_sees_calculated_percentage(client, student_headers):
    response = client.get("/api/students/me/attendance", headers=student_headers)
    assert response.status_code == 200
    body = response.json()
    assert body["total"] >= 1
    assert body["percentage"] == 100.0
    assert body["status"] == "safe"
    assert body["subjects"][0]["subject_code"] == "EE23301"


def test_absent_student_percentage_is_zero(client, seeded):
    """Student 2 was marked absent for the only session."""
    login = client.post(
        "/api/auth/login",
        json={"identifier": "student2@test.local", "password": "TestPass@123"},
    )
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}
    body = client.get("/api/students/me/attendance", headers=headers).json()
    assert body["absent"] >= 1
    assert body["percentage"] == 0.0
    assert body["status"] == "critical"


def test_editing_a_record_writes_an_audit_log(client, faculty_headers, seeded, session_id):
    db = SessionLocal()
    record = (
        db.query(AttendanceRecord)
        .filter(
            AttendanceRecord.session_id == session_id,
            AttendanceRecord.student_id == seeded["student_ids"][1],
        )
        .first()
    )
    record_id = record.id
    db.close()

    response = client.put(
        f"/api/attendance/records/{record_id}",
        headers=faculty_headers,
        json={"status": "present", "reason": "Produced a medical certificate"},
    )
    assert response.status_code == 200
    assert response.json()["status"] == "present"

    db = SessionLocal()
    audit = (
        db.query(AuditLog)
        .filter(AuditLog.action == "attendance_edited", AuditLog.entity_id == record_id)
        .first()
    )
    db.close()
    assert audit is not None
    assert "absent to present" in audit.description
    assert "medical certificate" in audit.description


def test_edit_updates_the_students_percentage(client, seeded):
    login = client.post(
        "/api/auth/login",
        json={"identifier": "student2@test.local", "password": "TestPass@123"},
    )
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}
    body = client.get("/api/students/me/attendance", headers=headers).json()
    assert body["percentage"] == 100.0
    assert body["status"] == "safe"
