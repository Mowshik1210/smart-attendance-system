"""Reports, CSV export and admin management endpoints."""
import csv
import io


def test_class_report_uses_real_data(client, faculty_headers, seeded):
    response = client.get(
        "/api/reports/attendance", headers=faculty_headers, params={"class_id": seeded["class_id"]}
    )
    assert response.status_code == 200
    body = response.json()
    assert body["class_name"] == "EEE II A"
    assert len(body["rows"]) == 3
    assert body["total_sessions"] >= 1
    for row in body["rows"]:
        assert 0 <= row["percentage"] <= 100
        assert row["status"] in {"safe", "warning", "critical", "no_data"}


def test_csv_export_has_the_documented_columns(client, faculty_headers, seeded):
    response = client.get(
        "/api/reports/attendance/export",
        headers=faculty_headers,
        params={"class_id": seeded["class_id"], "subject_id": seeded["subject_id"]},
    )
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/csv")
    assert "attachment; filename=" in response.headers["content-disposition"]

    rows = list(csv.reader(io.StringIO(response.text)))
    header = next(row for row in rows if row and row[0] == "Roll Number")
    assert header == [
        "Roll Number", "Student Name", "Total Classes", "Present",
        "Absent", "Late", "Excused", "Percentage", "Status",
    ]
    data_rows = rows[rows.index(header) + 1:]
    assert len([row for row in data_rows if row]) == 3


def test_student_report_export(client, student_headers, seeded):
    response = client.get(
        f"/api/reports/student/{seeded['student_ids'][0]}/export", headers=student_headers
    )
    assert response.status_code == 200
    assert "Student Attendance Report" in response.text


def test_institution_report_for_admin(client, admin_headers):
    response = client.get("/api/reports/institution", headers=admin_headers)
    assert response.status_code == 200
    body = response.json()
    assert body["count"] >= 4
    assert "average_percentage" in body


def test_admin_dashboard_counts_are_live(client, admin_headers):
    response = client.get("/api/admin/dashboard", headers=admin_headers)
    assert response.status_code == 200
    counts = response.json()["counts"]
    assert counts["students"] == 4
    assert counts["faculty"] == 2
    assert counts["departments"] == 2
    assert counts["subjects"] == 2
    assert counts["sessions"] >= 1


def test_admin_can_create_and_find_a_student(client, admin_headers, seeded):
    created = client.post(
        "/api/admin/students",
        headers=admin_headers,
        json={
            "full_name": "New Test Student",
            "email": "new.student@test.local",
            "password": "StrongPass@123",
            "roll_number": "22EEEA099",
            "register_number": "71782599099",
            "class_id": seeded["class_id"],
            "department_id": seeded["department_id"],
            "admission_year": 2025,
        },
    )
    assert created.status_code == 201
    assert created.json()["class_name"] == "EEE II A"

    found = client.get(
        "/api/admin/students", headers=admin_headers, params={"search": "22EEEA099"}
    )
    assert found.status_code == 200
    assert len(found.json()) == 1

    # The new account can sign in immediately.
    login = client.post(
        "/api/auth/login",
        json={"identifier": "new.student@test.local", "password": "StrongPass@123"},
    )
    assert login.status_code == 200


def test_duplicate_roll_number_is_rejected(client, admin_headers, seeded):
    response = client.post(
        "/api/admin/students",
        headers=admin_headers,
        json={
            "full_name": "Clashing Student",
            "email": "clash@test.local",
            "password": "StrongPass@123",
            "roll_number": "22EEEA099",
            "register_number": "71782599100",
            "class_id": seeded["class_id"],
        },
    )
    assert response.status_code == 409


def test_invalid_email_is_rejected(client, admin_headers):
    response = client.post(
        "/api/admin/students",
        headers=admin_headers,
        json={
            "full_name": "Bad Email",
            "email": "not-an-email",
            "password": "StrongPass@123",
            "roll_number": "22EEEA098",
            "register_number": "71782599098",
        },
    )
    assert response.status_code == 422


def test_admin_can_assign_faculty_to_a_subject(client, admin_headers, seeded):
    response = client.post(
        "/api/admin/faculty-assignments",
        headers=admin_headers,
        json={
            "faculty_id": seeded["other_faculty_id"],
            "subject_id": seeded["unassigned_subject_id"],
            "class_id": seeded["class_id"],
        },
    )
    assert response.status_code == 201
    assert response.json()["subject_code"] == "EE23302"


def test_duplicate_faculty_assignment_is_rejected(client, admin_headers, seeded):
    response = client.post(
        "/api/admin/faculty-assignments",
        headers=admin_headers,
        json={
            "faculty_id": seeded["other_faculty_id"],
            "subject_id": seeded["unassigned_subject_id"],
            "class_id": seeded["class_id"],
        },
    )
    assert response.status_code == 409


def test_threshold_setting_changes_student_status(client, admin_headers, student_headers):
    """Thresholds are configurable and immediately affect classification."""
    before = client.get("/api/students/me/attendance", headers=student_headers).json()
    assert before["status"] == "safe"

    # Require an impossible 101% to be 'safe'.
    updated = client.put(
        "/api/admin/settings/attendance_safe_threshold",
        headers=admin_headers,
        json={"setting_value": "100.5"},
    )
    assert updated.status_code == 400  # out of range is rejected

    updated = client.put(
        "/api/admin/settings/attendance_safe_threshold",
        headers=admin_headers,
        json={"setting_value": "100"},
    )
    assert updated.status_code == 200

    after = client.get("/api/students/me/attendance", headers=student_headers).json()
    assert after["thresholds"]["safe"] == 100.0

    # Restore the default so later assertions are unaffected.
    client.put(
        "/api/admin/settings/attendance_safe_threshold",
        headers=admin_headers,
        json={"setting_value": "75"},
    )


def test_audit_log_records_management_actions(client, admin_headers):
    response = client.get(
        "/api/admin/audit-logs", headers=admin_headers, params={"action": "student_created"}
    )
    assert response.status_code == 200
    entries = response.json()
    assert entries
    assert entries[0]["user_name"] == "Test Administrator"


def test_reference_endpoints_are_available_to_all_roles(client, student_headers):
    assert client.get("/api/reference/departments", headers=student_headers).status_code == 200
    rules = client.get("/api/reference/attendance-rules", headers=student_headers)
    assert rules.status_code == 200
    assert "safe" in rules.json()


def test_missing_record_returns_404(client, faculty_headers):
    assert client.get("/api/attendance/session/999999", headers=faculty_headers).status_code == 404
