"""Role-based authorization: every rule is enforced by the backend."""


def test_student_cannot_access_admin_dashboard(client, student_headers):
    assert client.get("/api/admin/dashboard", headers=student_headers).status_code == 403


def test_student_cannot_list_admin_students(client, student_headers):
    assert client.get("/api/admin/students", headers=student_headers).status_code == 403


def test_faculty_cannot_access_admin_endpoints(client, faculty_headers):
    assert client.get("/api/admin/students", headers=faculty_headers).status_code == 403
    assert client.get("/api/admin/settings", headers=faculty_headers).status_code == 403


def test_admin_can_access_management_endpoints(client, admin_headers):
    assert client.get("/api/admin/dashboard", headers=admin_headers).status_code == 200
    assert client.get("/api/admin/students", headers=admin_headers).status_code == 200
    assert client.get("/api/admin/faculty", headers=admin_headers).status_code == 200
    assert client.get("/api/admin/settings", headers=admin_headers).status_code == 200


def test_student_cannot_create_attendance_session(client, student_headers, seeded):
    response = client.post(
        "/api/attendance/sessions",
        headers=student_headers,
        json={
            "subject_id": seeded["subject_id"],
            "class_id": seeded["class_id"],
            "session_date": "2026-01-15",
            "start_time": "09:00:00",
            "end_time": "09:50:00",
        },
    )
    assert response.status_code == 403


def test_faculty_cannot_use_unassigned_subject(client, faculty_headers, seeded):
    response = client.post(
        "/api/attendance/sessions",
        headers=faculty_headers,
        json={
            "subject_id": seeded["unassigned_subject_id"],
            "class_id": seeded["class_id"],
            "session_date": "2026-01-15",
            "start_time": "10:00:00",
            "end_time": "10:50:00",
        },
    )
    assert response.status_code == 403
    assert "not assigned" in response.json()["detail"].lower()


def test_faculty_cannot_touch_unrelated_class(client, other_faculty_headers, seeded):
    """A faculty member with no assignment for this class is blocked."""
    response = client.post(
        "/api/attendance/sessions",
        headers=other_faculty_headers,
        json={
            "subject_id": seeded["subject_id"],
            "class_id": seeded["class_id"],
            "session_date": "2026-01-15",
            "start_time": "11:00:00",
            "end_time": "11:50:00",
        },
    )
    assert response.status_code == 403


def test_faculty_cannot_view_roster_of_unassigned_class(client, faculty_headers, seeded):
    response = client.get(
        f"/api/faculty/classes/{seeded['other_class_id']}/students", headers=faculty_headers
    )
    assert response.status_code == 403


def test_student_cannot_view_another_students_attendance(client, student_headers, seeded):
    other_student_id = seeded["student_ids"][1]
    response = client.get(f"/api/attendance/student/{other_student_id}", headers=student_headers)
    assert response.status_code == 403


def test_student_can_view_own_attendance_by_id(client, student_headers, seeded):
    own_id = seeded["student_ids"][0]
    response = client.get(f"/api/attendance/student/{own_id}", headers=student_headers)
    assert response.status_code == 200


def test_student_cannot_report_on_a_class(client, student_headers, seeded):
    response = client.get(
        "/api/reports/attendance", headers=student_headers, params={"class_id": seeded["class_id"]}
    )
    assert response.status_code == 403


def test_faculty_cannot_access_institution_report(client, faculty_headers):
    assert client.get("/api/reports/institution", headers=faculty_headers).status_code == 403
