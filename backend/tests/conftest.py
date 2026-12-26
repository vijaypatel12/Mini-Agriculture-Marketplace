import os
import tempfile
from pathlib import Path

# Must be set before the app is imported, so tests never touch agrimarket.db.
_tmp = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
os.environ["DATABASE_URL"] = f"sqlite:///{(Path(_tmp.name) / 'test.db').as_posix()}"
os.environ["UPLOAD_DIR"] = str(Path(_tmp.name) / "uploads")
os.environ["SECRET_KEY"] = "test-secret-key-that-is-long-enough-123"
os.environ["ADMIN_EMAIL"] = "admin@example.com"
os.environ["ADMIN_PASSWORD"] = "admin-password"

import pytest
from fastapi.testclient import TestClient

from app.database import Base, SessionLocal, engine
from app.main import app
from app.routers.auth import failed_logins
from app.seed import seed


@pytest.fixture
def client():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    failed_logins.clear()
    with SessionLocal() as db:
        seed(db)
    with TestClient(app) as test_client:
        yield test_client


def _login(client, email, password):
    response = client.post("/api/auth/login", data={"username": email, "password": password})
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


@pytest.fixture
def admin(client):
    return _login(client, "admin@example.com", "admin-password")


@pytest.fixture
def make_customer(client):
    def make(email="farmer@example.com"):
        body = {"name": "Farmer", "email": email, "password": "password123"}
        assert client.post("/api/auth/register", json=body).status_code == 201
        return _login(client, email, "password123")

    return make


@pytest.fixture
def customer(make_customer):
    return make_customer()


@pytest.fixture
def ids(client):
    """Seeded product ids by name."""
    return {p["name"]: p["id"] for p in client.get("/api/products").json()["items"]}
