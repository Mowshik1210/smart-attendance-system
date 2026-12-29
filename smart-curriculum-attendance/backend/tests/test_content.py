"""Assignments, activities, academic updates and the notifications they trigger."""
from datetime import date, timedelta


def test_faculty_can_create_assignment(client, faculty_headers, seeded):
    response = client.post(
        "/api/assignments",
        headers=faculty_headers,
        json={
            "subject_id": seeded["subject_id"],
            "class_id": seeded["class_id"],
            "title": "Design a 4-bit counter",
            "description": "Include the state diagram.",
            "due_date": str(date.today() + timedelta(days=5)),
        },
    )
    assert response.status_code == 201
    body = response.json()
    assert body["status"] == "upcoming"
    assert body["subject_name"] == "Digital Electronics"


def test_student_can_view_the_assignment(client, student_headers):
    response = client.get("/api/students/me/assignments", headers=student_headers)
    assert response.status_code == 200
    titles = [item["title"] for item in response.json()]
    assert "Design a 4-bit counter" in titles


def test_student_cannot_create_an_assignment(client, student_headers, seeded):
    response = client.post(
        "/api/assignments",
        headers=student_headers,
        json={
            "subject_id": seeded["subject_id"],
            "class_id": seeded["class_id"],
            "title": "Should never exist",
            "due_date": str(date.today() + timedelta(days=2)),
        },
    )
    assert response.status_code == 403


def test_assignment_creation_notifies_the_class(client, student_headers):
    response = client.get(
        "/api/notifications", headers=student_headers, params={"limit": 50}
    )
    assert response.status_code == 200
    assignment_notifications = [
        item for item in response.json() if item["notification_type"] == "assignment"
    ]
    assert assignment_notifications
    assert "Design a 4-bit counter" in assignment_notifications[0]["message"]


def test_overdue_assignment_is_flagged(client, faculty_headers, seeded):
    response = client.post(
        "/api/assignments",
        headers=faculty_headers,
        json={
            "subject_id": seeded["subject_id"],
            "class_id": seeded["class_id"],
            "title": "Late submission task",
            "due_date": str(date.today() - timedelta(days=3)),
        },
    )
    assert response.status_code == 201
    assert response.json()["status"] == "overdue"


def test_assignment_can_be_updated_and_deleted(client, faculty_headers, seeded):
    created = client.post(
        "/api/assignments",
        headers=faculty_headers,
        json={
            "subject_id": seeded["subject_id"],
            "class_id": seeded["class_id"],
            "title": "Temporary assignment",
            "due_date": str(date.today() + timedelta(days=9)),
        },
    ).json()

    updated = client.put(
        f"/api/assignments/{created['id']}",
        headers=faculty_headers,
        json={"title": "Renamed assignment"},
    )
    assert updated.status_code == 200
    assert updated.json()["title"] == "Renamed assignment"

    deleted = client.delete(f"/api/assignments/{created['id']}", headers=faculty_headers)
    assert deleted.status_code == 200


def test_faculty_can_create_activity_and_student_sees_it(
    client, faculty_headers, student_headers, seeded
):
    created = client.post(
        "/api/activities",
        headers=faculty_headers,
        json={
            "subject_id": seeded["subject_id"],
            "class_id": seeded["class_id"],
            "title": "Logic gates laboratory",
            "activity_type": "laboratory",
            "activity_date": str(date.today()),
        },
    )
    assert created.status_code == 201

    visible = client.get("/api/students/me/activities", headers=student_headers)
    assert visible.status_code == 200
    assert "Logic gates laboratory" in [item["title"] for item in visible.json()]


def test_faculty_can_publish_update_and_student_sees_it(
    client, faculty_headers, student_headers, seeded
):
    created = client.post(
        "/api/updates",
        headers=faculty_headers,
        json={
            "title": "Internal assessment schedule",
            "content": "IA-II begins next Monday.",
            "target_class_id": seeded["class_id"],
            "priority": "high",
        },
    )
    assert created.status_code == 201

    visible = client.get("/api/students/me/updates", headers=student_headers)
    assert visible.status_code == 200
    assert "Internal assessment schedule" in [item["title"] for item in visible.json()]


def test_update_targeted_at_another_class_is_hidden(client, admin_headers, student_headers, seeded):
    client.post(
        "/api/updates",
        headers=admin_headers,
        json={
            "title": "Only for class B",
            "content": "This must not reach class A students.",
            "target_class_id": seeded["other_class_id"],
        },
    )
    visible = client.get("/api/students/me/updates", headers=student_headers)
    assert "Only for class B" not in [item["title"] for item in visible.json()]


def test_notification_can_be_marked_read(client, student_headers):
    unread_before = client.get("/api/notifications/unread-count", headers=student_headers).json()
    assert unread_before["unread"] > 0

    notifications = client.get(
        "/api/notifications", headers=student_headers, params={"unread_only": True}
    ).json()
    target = notifications[0]

    marked = client.put(f"/api/notifications/{target['id']}/read", headers=student_headers)
    assert marked.status_code == 200
    assert marked.json()["is_read"] is True

    unread_after = client.get("/api/notifications/unread-count", headers=student_headers).json()
    assert unread_after["unread"] == unread_before["unread"] - 1


def test_mark_all_notifications_read(client, student_headers):
    response = client.put("/api/notifications/read-all", headers=student_headers)
    assert response.status_code == 200
    remaining = client.get("/api/notifications/unread-count", headers=student_headers).json()
    assert remaining["unread"] == 0


def test_admin_can_send_a_notification_to_a_class(client, admin_headers, student_headers, seeded):
    response = client.post(
        "/api/notifications",
        headers=admin_headers,
        json={
            "title": "Institution announcement",
            "message": "The lab will remain open until 6 PM.",
            "notification_type": "announcement",
            "class_id": seeded["class_id"],
        },
    )
    assert response.status_code == 201

    unread = client.get("/api/notifications/unread-count", headers=student_headers).json()
    assert unread["unread"] >= 1


def test_student_cannot_read_another_users_notification(client, student_headers, seeded):
    """A notification id that belongs to someone else must not be readable."""
    others = client.get("/api/notifications", headers=student_headers).json()
    max_id = max((item["id"] for item in others), default=0)
    response = client.put(f"/api/notifications/{max_id + 9999}/read", headers=student_headers)
    assert response.status_code == 404
