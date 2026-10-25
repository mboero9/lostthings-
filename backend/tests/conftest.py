import os
import secrets
from pathlib import Path

import pytest
from cryptography.fernet import Fernet

os.environ.setdefault("JWT_SECRET", secrets.token_hex(32))
os.environ.setdefault("ENCRYPTION_KEY", Fernet.generate_key().decode())
os.environ.setdefault("RATE_LIMITS_ENABLED", "false")
if os.environ.get("TEST_DATABASE_URL"):
    os.environ["DATABASE_URL"] = os.environ["TEST_DATABASE_URL"]


@pytest.fixture(scope="session")
def client():
    if not os.environ.get("TEST_DATABASE_URL"):
        pytest.skip(
            "Requiere TEST_DATABASE_URL de una base PostgreSQL/PostGIS exclusiva de pruebas"
        )
    import psycopg
    from fastapi.testclient import TestClient

    from app.main import app

    url = os.environ["TEST_DATABASE_URL"]
    # Never erase a pre-existing database. Tests require an EMPTY dedicated database.
    with psycopg.connect(url, autocommit=True) as conn:
        existing = conn.execute("SELECT to_regclass('public.users')").fetchone()[0]
        if existing:
            raise RuntimeError("La base de pruebas debe estar vacía. No se eliminó ningún dato.")
        conn.execute(
            (Path(__file__).parents[1] / "migrations/001_initial.sql").read_text(), prepare=False
        )
    with TestClient(app) as http:
        yield http


@pytest.fixture
def accounts(client):
    from app.db import transaction
    from app.security import passwords, session_token

    users = {}
    with transaction() as conn:
        for label in ("finder", "owner", "stranger", "moderator", "partner", "other_partner"):
            row = conn.execute(
                """INSERT INTO users(email,display_name,password_hash,email_verified_at,role,adult_confirmed)
              VALUES(%s,%s,%s,now(),%s,true) RETURNING id""",
                (
                    f"{label}-{secrets.token_hex(8)}@example.com",
                    label,
                    passwords.hash("Example-test-password-31"),
                    "moderator"
                    if label == "moderator"
                    else "partner"
                    if "partner" in label
                    else "user",
                ),
            ).fetchone()
            token = session_token(conn, row["id"])
            users[label] = {"id": str(row["id"]), "headers": {"Authorization": f"Bearer {token}"}}
    return users


@pytest.fixture
def found_post(client, accounts):
    data = {
        "kind": "found",
        "category": "keys",
        "title": "Llaves con llavero verde",
        "description": "Encontré un juego de llaves en la vereda.",
        "occurred_on": "2026-01-01",
        "latitude": -34.6037123,
        "longitude": -58.3816123,
    }
    response = client.post("/posts", json=data, headers=accounts["finder"]["headers"])
    assert response.status_code == 201, response.text
    post = response.json()
    response = client.post(
        f"/moderation/posts/{post['id']}",
        json={"action": "approve", "reason": "Revisión de privacidad completa"},
        headers=accounts["moderator"]["headers"],
    )
    assert response.status_code == 200, response.text
    return {**post, "source": data}


def complete_return(client, accounts, post_id):
    claim = client.post(
        f"/posts/{post_id}/claims",
        json={"proof": "El llavero tiene una marca azul oculta."},
        headers=accounts["owner"]["headers"],
    )
    assert claim.status_code == 201, claim.text
    claim_id = claim.json()["id"]
    result = client.post(f"/claims/{claim_id}/accept", headers=accounts["finder"]["headers"])
    assert result.status_code == 200, result.text
    return_id = result.json()["id"]
    for label in ("owner", "finder"):
        result = client.post(f"/returns/{return_id}/confirm", headers=accounts[label]["headers"])
        assert result.status_code == 200, result.text
    return return_id
