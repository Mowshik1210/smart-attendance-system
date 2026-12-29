"""Authentication and session handling."""
from tests.conftest import PASSWORD


def test_health_endpoint_reports_database(client):
    response = client.get("/api/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["database"] == "connected"


def test_login_with_email_succeeds(client):
    response = client.post(
        "/api/auth/login", json={"identifier": "student1@test.local", "password": PASSWORD}
    )
    assert response.status_code == 200
    body = response.json()
    assert body["token_type"] == "bearer"
    assert body["user"]["role"] == "student"
    assert "password_hash" not in body["user"]


def test_login_with_username_succeeds(client):
    response = client.post(
        "/api/auth/login", json={"identifier": "faculty", "password": PASSWORD}
    )
    assert response.status_code == 200
    assert response.json()["user"]["role"] == "faculty"


def test_login_is_case_insensitive_for_email(client):
    response = client.post(
        "/api/auth/login", json={"identifier": "ADMIN@TEST.LOCAL", "password": PASSWORD}
    )
    assert response.status_code == 200


def test_login_with_wrong_password_fails(client):
    response = client.post(
        "/api/auth/login", json={"identifier": "student1@test.local", "password": "wrong-password"}
    )
    assert response.status_code == 401
    assert response.json()["detail"] == "Invalid email/username or password."


def test_login_with_unknown_user_gives_same_error(client):
    response = client.post(
        "/api/auth/login", json={"identifier": "ghost@test.local", "password": PASSWORD}
    )
    assert response.status_code == 401
    assert response.json()["detail"] == "Invalid email/username or password."


def test_request_without_token_is_rejected(client):
    assert client.get("/api/students/me/attendance").status_code == 401


def test_request_with_invalid_token_is_rejected(client):
    response = client.get(
        "/api/students/me/attendance", headers={"Authorization": "Bearer not-a-real-token"}
    )
    assert response.status_code == 401


def test_me_returns_role_context(client, student_headers):
    response = client.get("/api/auth/me", headers=student_headers)
    assert response.status_code == 200
    body = response.json()
    assert body["user"]["role"] == "student"
    assert body["student"]["roll_number"] == "22EEEA001"
    assert body["faculty"] is None


def test_logout_succeeds(client, student_headers):
    response = client.post("/api/auth/logout", headers=student_headers)
    assert response.status_code == 200
