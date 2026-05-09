import pytest
from services.auth_service import AuthService
from db.models import User, Organization, SNMPCredential


@pytest.fixture
def admin_token_headers(client, db_session):
    org = Organization(name="Test Org Discovery", description="Test Desc")
    db_session.add(org)
    db_session.commit()
    db_session.refresh(org)

    hashed_pw = AuthService.get_password_hash("adminpass")
    user = User(
        username="admin",
        hashed_password=hashed_pw,
        role="admin",
        is_superuser=False,
        organization_id=org.id,
    )
    db_session.add(user)
    db_session.commit()

    response = client.post(
        "/api/v1/auth/token",
        data={"username": "admin", "password": "adminpass"},
    )
    token = response.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_discovery_start(client, admin_token_headers):
    response = client.post(
        "/api/v1/discovery/start",
        json={"seed_ip": "192.168.1.1"},
        headers=admin_token_headers,
    )
    assert response.status_code == 200
    assert response.json()["status"] == "started"


def test_discovery_start_with_ssh_initial_cred(client, admin_token_headers, db_session):
    response = client.post(
        "/api/v1/discovery/start",
        json={
            "seed_ip": "10.0.0.248",
            "initial_cred": {
                "connection_type": "SSH",
                "version": 2,
                "community": "sifre",
                "username": "admin",
            },
        },
        headers=admin_token_headers,
    )
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "started"

    seed_cred = (
        db_session.query(SNMPCredential)
        .filter(SNMPCredential.name == "Seed-10.0.0.248")
        .first()
    )
    assert seed_cred is not None
    assert seed_cred.connection_type == "SSH"


def test_discovery_start_invalid_ip(client, admin_token_headers):
    response = client.post(
        "/api/v1/discovery/start",
        json={"seed_ip": "999.999.999.999"},
        headers=admin_token_headers,
    )
    assert response.status_code == 422
