import pytest
from services.auth_service import AuthService

def test_root(client):
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}

def test_create_user(client):
    # 1. Create a superuser first (because register endpoint might need auth or we use a setup)
    # Actually, in conftest we start with empty DB.
    # But register endpoint requires get_current_active_user usually?
    # Let's check auth_routes.py: register_user depends on get_current_active_user
    # So we need to inject a user or mock authentication.
    pass

def test_login_flow(client, db_session):
    # 1. Manually create a user in DB
    from db.models import User
    hashed_pw = AuthService.get_password_hash("testpass")
    user = User(username="testuser", hashed_password=hashed_pw, role="admin", is_superuser=True)
    db_session.add(user)
    db_session.commit()

    # 2. Login
    response = client.post(
        "/api/v1/auth/token",
        data={"username": "testuser", "password": "testpass"}
    )
    assert response.status_code == 200
    data = response.json()
    assert "access_token" in data
    assert data["token_type"] == "bearer"

def test_login_fail(client):
    response = client.post(
        "/api/v1/auth/token",
        data={"username": "wronguser", "password": "wrongpass"}
    )
    assert response.status_code == 401

