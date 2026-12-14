from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from io import BytesIO
from uuid import uuid4

from conftest import complete_return
from PIL import Image

from app.db import transaction
from app.security import digest


def test_location_nearby_and_visibility(client, accounts, found_post):
    post_id = found_post["id"]
    result = client.get(f"/posts/{post_id}")
    assert result.status_code == 200
    data = result.json()
    assert "exact_location_cipher" not in data and "email" not in data
    assert data["latitude"] != found_post["source"]["latitude"]
    assert data["longitude"] != found_post["source"]["longitude"]
    params = dict(latitude=data["latitude"], longitude=data["longitude"], radius_m=500)
    near = client.get("/posts", params=params)
    assert post_id in [row["id"] for row in near.json()["items"]]
    far = client.get("/posts", params=dict(latitude=40, longitude=2, radius_m=500))
    assert post_id not in [row["id"] for row in far.json()["items"]]
    assert (
        client.get(
            f"/posts/{post_id}/private-location", headers=accounts["owner"]["headers"]
        ).status_code
        == 404
    )
    precise = client.get(
        f"/posts/{post_id}/private-location", headers=accounts["finder"]["headers"]
    )
    assert precise.json()["latitude"] == found_post["source"]["latitude"]
    with transaction() as conn:
        assert conn.execute(
            "SELECT indexdef FROM pg_indexes WHERE indexname='posts_geo_idx'"
        ).fetchone()


def test_pending_post_and_document_photos(client, accounts):
    data = dict(
        kind="found",
        category="documents",
        title="Documento encontrado",
        description="Encontré un documento en la plaza.",
        occurred_on="2026-01-01",
        latitude=-34.6,
        longitude=-58.4,
    )
    result = client.post("/posts", json=data, headers=accounts["finder"]["headers"])
    assert result.status_code == 201
    post_id = result.json()["id"]
    assert client.get(f"/posts/{post_id}").status_code == 404
    out = BytesIO()
    Image.new("RGB", (10, 10)).save(out, "PNG")
    result = client.post(
        f"/posts/{post_id}/photos",
        files={"file": ("id.png", out.getvalue(), "image/png")},
        headers=accounts["finder"]["headers"],
    )
    assert result.status_code == 422
    assert (
        client.post(
            "/posts", json={**data, "title": "DNI 12345678"}, headers=accounts["finder"]["headers"]
        ).status_code
        == 422
    )


def test_photo_is_reencoded_without_metadata_and_reenters_moderation(client, accounts, found_post):
    out = BytesIO()
    image = Image.new("RGB", (25, 25))
    exif = Image.Exif()
    exif[270] = "private metadata"
    image.save(out, "JPEG", exif=exif)
    result = client.post(
        f"/posts/{found_post['id']}/photos",
        files={"file": ("arbitrary.exe", out.getvalue(), "image/jpeg")},
        headers=accounts["finder"]["headers"],
    )
    assert result.status_code == 201, result.text
    photo_id = result.json()["id"]
    assert client.get(f"/photos/{photo_id}").status_code == 404
    assert (
        client.get(
            f"/moderation/photos/{photo_id}", headers=accounts["stranger"]["headers"]
        ).status_code
        == 403
    )
    content = client.get(
        f"/moderation/photos/{photo_id}", headers=accounts["moderator"]["headers"]
    ).content
    assert b"private metadata" not in content
    assert len(Image.open(BytesIO(content)).getexif()) == 0


def test_private_chat_blocking_and_moderation_rbac(client, accounts, found_post):
    result = client.post(
        f"/posts/{found_post['id']}/claims",
        json={"proof": "El llavero tiene una marca azul en el dorso."},
        headers=accounts["owner"]["headers"],
    )
    claim_id = result.json()["id"]
    result = client.post(
        f"/claims/{claim_id}/messages",
        json={"body": "Podemos ir a la plaza a la tarde."},
        headers=accounts["owner"]["headers"],
    )
    assert result.status_code == 201
    assert (
        client.get(
            f"/claims/{claim_id}/messages", headers=accounts["stranger"]["headers"]
        ).status_code
        == 404
    )
    assert (
        client.get(
            f"/claims/{claim_id}/messages", headers=accounts["moderator"]["headers"]
        ).status_code
        == 404
    )
    rows = client.get(f"/claims/{claim_id}/messages", headers=accounts["finder"]["headers"]).json()
    assert rows[0]["body"] == "Podemos ir a la plaza a la tarde."
    assert "body_cipher" not in rows[0]
    with transaction() as conn:
        cipher = conn.execute(
            "SELECT body_cipher FROM messages WHERE claim_id=%s", (claim_id,)
        ).fetchone()["body_cipher"]
        assert "Podemos" not in cipher
    report = client.post(
        f"/claims/{claim_id}/reports",
        json={"reason": "abuse", "detail": "Quiero que se revise el mensaje."},
        headers=accounts["owner"]["headers"],
    )
    assert report.status_code == 201
    evidence = client.get(
        f"/moderation/reports/{report.json()['id']}/evidence",
        headers=accounts["moderator"]["headers"],
    )
    assert evidence.status_code == 200 and evidence.json()[0]["body"] == rows[0]["body"]
    assert (
        client.get("/moderation/reports", headers=accounts["owner"]["headers"]).status_code == 403
    )
    assert (
        client.post(
            f"/users/{accounts['finder']['id']}/block", headers=accounts["owner"]["headers"]
        ).status_code
        == 204
    )
    assert (
        client.post(
            f"/claims/{claim_id}/messages",
            json={"body": "Otro mensaje"},
            headers=accounts["finder"]["headers"],
        ).status_code
        == 403
    )


def test_reward_requires_both_confirmations_and_one_review(client, accounts, found_post):
    return_id = complete_return(client, accounts, found_post["id"])
    assert client.get("/auth/me", headers=accounts["finder"]["headers"]).json()["points"] == 0
    result = client.post(
        f"/moderation/returns/{return_id}",
        json={"action": "approve", "reason": "Devolución acreditada sin indicios de fraude"},
        headers=accounts["moderator"]["headers"],
    )
    assert result.status_code == 200, result.text
    assert client.get("/auth/me", headers=accounts["finder"]["headers"]).json()["points"] == 100
    assert (
        client.post(
            f"/moderation/returns/{return_id}",
            json={"action": "approve", "reason": "No duplicar"},
            headers=accounts["moderator"]["headers"],
        ).status_code
        == 409
    )
    assert client.get("/auth/me", headers=accounts["finder"]["headers"]).json()["points"] == 100


def test_one_confirmation_does_not_earn_points(client, accounts, found_post):
    claim_id = client.post(
        f"/posts/{found_post['id']}/claims",
        json={"proof": "El llavero tiene una marca azul oculta."},
        headers=accounts["owner"]["headers"],
    ).json()["id"]
    return_id = client.post(
        f"/claims/{claim_id}/accept", headers=accounts["finder"]["headers"]
    ).json()["id"]
    assert not client.post(
        f"/returns/{return_id}/confirm", headers=accounts["finder"]["headers"]
    ).json()["both_confirmed"]
    assert (
        client.post(
            f"/moderation/returns/{return_id}",
            json={"action": "approve", "reason": "Intento prematuro"},
            headers=accounts["moderator"]["headers"],
        ).status_code
        == 409
    )


def prepare_coupon(accounts, balance=100, stock=1):
    with transaction() as conn:
        partner = conn.execute(
            "INSERT INTO partners(name) VALUES('Comercio de prueba') RETURNING id"
        ).fetchone()["id"]
        conn.execute(
            "INSERT INTO partner_members(user_id,partner_id) VALUES(%s,%s)",
            (accounts["partner"]["id"], partner),
        )
        coupon = conn.execute(
            """INSERT INTO coupons(partner_id,title,terms,points_cost,stock,expires_at)
          VALUES(%s,'Descuento de prueba','Sólo un uso, sin combinación con otras promociones.',100,%s,%s) RETURNING id""",
            (partner, stock, datetime.now(timezone.utc) + timedelta(days=3)),
        ).fetchone()["id"]
        if balance:
            conn.execute(
                "INSERT INTO points_ledger(user_id,delta) VALUES(%s,%s)",
                (accounts["finder"]["id"], balance),
            )
        return str(coupon)


def test_atomic_redemption_and_merchant_access(client, accounts):
    coupon_id = prepare_coupon(accounts)
    key = str(uuid4())
    a = client.post(
        f"/coupons/{coupon_id}/redeem",
        json={"idempotency_key": key},
        headers=accounts["finder"]["headers"],
    )
    b = client.post(
        f"/coupons/{coupon_id}/redeem",
        json={"idempotency_key": key},
        headers=accounts["finder"]["headers"],
    )
    assert a.status_code == 201 and a.json() == b.json()
    code = a.json()["code"]
    assert client.get("/auth/me", headers=accounts["finder"]["headers"]).json()["points"] == 0
    assert (
        client.post(
            "/partner/consume", json={"code": code}, headers=accounts["other_partner"]["headers"]
        ).status_code
        == 404
    )
    assert (
        client.post(
            "/partner/consume", json={"code": code}, headers=accounts["partner"]["headers"]
        ).status_code
        == 200
    )
    assert (
        client.post(
            "/partner/consume", json={"code": code}, headers=accounts["partner"]["headers"]
        ).status_code
        == 409
    )


def test_concurrent_redemptions_cannot_double_spend(client, accounts):
    coupon_id = prepare_coupon(accounts, balance=100, stock=10)

    def redeem(_):
        return client.post(
            f"/coupons/{coupon_id}/redeem",
            json={"idempotency_key": str(uuid4())},
            headers=accounts["finder"]["headers"],
        ).status_code

    with ThreadPoolExecutor(max_workers=2) as executor:
        statuses = sorted(executor.map(redeem, range(2)))
    assert statuses == [201, 409]
    assert client.get("/auth/me", headers=accounts["finder"]["headers"]).json()["points"] == 0


def test_stock_and_expiry_are_enforced(client, accounts):
    coupon_id = prepare_coupon(accounts, balance=300, stock=1)
    a = client.post(
        f"/coupons/{coupon_id}/redeem",
        json={"idempotency_key": str(uuid4())},
        headers=accounts["finder"]["headers"],
    )
    b = client.post(
        f"/coupons/{coupon_id}/redeem",
        json={"idempotency_key": str(uuid4())},
        headers=accounts["finder"]["headers"],
    )
    assert a.status_code == 201 and b.status_code == 409
    with transaction() as conn:
        conn.execute(
            "UPDATE coupons SET stock=3,expires_at=now()-interval '1 minute' WHERE id=%s",
            (coupon_id,),
        )
    assert (
        client.post(
            "/partner/consume",
            json={"code": a.json()["code"]},
            headers=accounts["partner"]["headers"],
        ).status_code
        == 409
    )


def test_account_deletion_removes_personal_content_and_invalidates_session(
    client, accounts, found_post
):
    coupon_id = prepare_coupon(accounts)
    for _ in range(1):
        assert (
            client.post(
                f"/coupons/{coupon_id}/redeem",
                json={"idempotency_key": str(uuid4())},
                headers=accounts["finder"]["headers"],
            ).status_code
            == 201
        )
    result = client.request(
        "DELETE",
        "/auth/me",
        json={"password": "Example-test-password-31"},
        headers=accounts["finder"]["headers"],
    )
    assert result.status_code == 204, result.text
    assert client.get("/auth/me", headers=accounts["finder"]["headers"]).status_code == 401
    assert client.get(f"/posts/{found_post['id']}").status_code == 404
    with transaction() as conn:
        assert (
            conn.execute("SELECT id FROM users WHERE id=%s", (accounts["finder"]["id"],)).fetchone()
            is None
        )
        row = conn.execute(
            "SELECT user_id,code_cipher,status FROM redemptions WHERE coupon_id=%s", (coupon_id,)
        ).fetchone()
        assert row["user_id"] is None and row["code_cipher"] == "" and row["status"] == "cancelled"


def test_verify_token_is_single_use_and_password_reset_revokes_sessions(client, accounts):
    uid = accounts["owner"]["id"]
    token = "verify-token-that-is-long-and-unique"
    reset = "reset-token-that-is-long-and-unique"
    with transaction() as conn:
        conn.execute("UPDATE users SET email_verified_at=NULL WHERE id=%s", (uid,))
        conn.execute(
            "INSERT INTO email_tokens(token_hash,user_id,purpose,expires_at) VALUES(%s,%s,'verify',now()+interval '10 minutes')",
            (digest(token), uid),
        )
    assert client.post("/auth/verify", json={"token": token}).status_code == 200
    assert client.post("/auth/verify", json={"token": token}).status_code == 400
    with transaction() as conn:
        conn.execute(
            "INSERT INTO email_tokens(token_hash,user_id,purpose,expires_at) VALUES(%s,%s,'reset',now()+interval '10 minutes')",
            (digest(reset), uid),
        )
    assert (
        client.post(
            "/auth/reset", json={"token": reset, "password": "A-new-test-password-2026"}
        ).status_code
        == 200
    )
    assert client.get("/auth/me", headers=accounts["owner"]["headers"]).status_code == 401


def test_lost_post_rewards_the_responder(client, accounts):
    data = dict(
        kind="lost",
        category="keys",
        title="Perdí mis llaves",
        description="Perdí unas llaves con un llavero verde.",
        occurred_on="2026-01-01",
        latitude=-34.6,
        longitude=-58.4,
    )
    post_id = client.post("/posts", json=data, headers=accounts["owner"]["headers"]).json()["id"]
    client.post(
        f"/moderation/posts/{post_id}",
        json={"action": "approve", "reason": "Revisión correcta"},
        headers=accounts["moderator"]["headers"],
    )
    claim_id = client.post(
        f"/posts/{post_id}/claims",
        json={"proof": "Encontré un llavero con una marca azul oculta."},
        headers=accounts["finder"]["headers"],
    ).json()["id"]
    return_id = client.post(
        f"/claims/{claim_id}/accept", headers=accounts["owner"]["headers"]
    ).json()["id"]
    with transaction() as conn:
        record = conn.execute("SELECT * FROM returns WHERE id=%s", (return_id,)).fetchone()
        assert (
            str(record["finder_id"]) == accounts["finder"]["id"]
            and str(record["owner_id"]) == accounts["owner"]["id"]
        )


def test_registration_verification_login_and_logout(client, monkeypatch):
    import secrets

    import app.mail as mail

    sent = []

    class Mailbox:
        def __init__(self, *args, **kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            pass

        def send_message(self, message):
            sent.append(message)

    monkeypatch.setattr(mail.smtplib, "SMTP", Mailbox)
    email = f"registration-{secrets.token_hex(8)}@example.com"
    payload = {
        "email": email,
        "password": "Registration-test-password-31",
        "display_name": "Vecino",
        "terms_accepted": True,
        "adult_confirmed": True,
    }
    assert client.post("/auth/register", json=payload).status_code == 202
    assert len(sent) == 1 and sent[0]["To"] == email
    import re

    content = sent[0].get_content()
    code = re.search(r"\?verify=([A-Za-z0-9_-]+)", content).group(1)
    assert code in content.split("\n\n")[3]
    login = client.post("/auth/login", json={"email": email, "password": payload["password"]})
    assert login.status_code == 200
    headers = {"Authorization": "Bearer " + login.json()["access_token"]}
    assert not client.get("/auth/me", headers=headers).json()["verified"]
    data = {
        "kind": "found",
        "category": "keys",
        "title": "Unas llaves",
        "description": "Encontré un juego de llaves.",
        "occurred_on": "2026-01-01",
        "latitude": -34.6,
        "longitude": -58.4,
    }
    assert client.post("/posts", json=data, headers=headers).status_code == 403
    assert client.post("/auth/verify", json={"token": code}).status_code == 200
    assert client.get("/auth/me", headers=headers).json()["verified"]
    assert client.post("/auth/logout", headers=headers).status_code == 204
    assert client.get("/auth/me", headers=headers).status_code == 401


def test_rate_limit_is_committed_even_when_request_is_rejected(client, accounts, monkeypatch):
    from fastapi import HTTPException

    from app.config import settings
    from app.security import limit

    monkeypatch.setattr(settings(), "rate_limits_enabled", True)
    key = "isolated-" + str(uuid4())
    limit(key, 1, 60)
    for _ in range(2):
        try:
            limit(key, 1, 60)
            raise AssertionError("Debió limitar el intento")
        except HTTPException as error:
            assert error.status_code == 429 and error.headers["Retry-After"] == "60"


def test_mail_uses_resend_https_api_when_configured(client, monkeypatch):
    import secrets

    import httpx

    import app.mail as mail
    from app.config import settings

    calls = []

    class Response:
        def raise_for_status(self):
            return None

    def fake_post(url, headers, json, timeout):
        calls.append({"url": url, "headers": headers, "json": json})
        return Response()

    def no_smtp(*args, **kwargs):
        raise AssertionError("SMTP no debe usarse si hay clave de Resend")

    monkeypatch.setattr(settings(), "resend_api_key", "re_test_key")
    monkeypatch.setattr(mail.httpx, "post", fake_post)
    monkeypatch.setattr(mail.smtplib, "SMTP", no_smtp)
    email = f"resend-{secrets.token_hex(8)}@example.com"
    payload = {
        "email": email,
        "password": "Registration-test-password-31",
        "display_name": "Vecina",
        "terms_accepted": True,
        "adult_confirmed": True,
    }
    assert client.post("/auth/register", json=payload).status_code == 202
    assert calls[0]["url"] == "https://api.resend.com/emails"
    assert calls[0]["headers"]["Authorization"] == "Bearer re_test_key"
    assert calls[0]["json"]["to"] == [email]
    assert "código de un solo uso" in calls[0]["json"]["text"]

    def failing_post(*args, **kwargs):
        raise httpx.ConnectError("sin red")

    monkeypatch.setattr(mail.httpx, "post", failing_post)
    response = client.post("/auth/forgot", json={"email": email})
    assert response.status_code == 503


def test_validation_errors_are_clear_spanish_messages(client):
    payload = {
        "email": "sin-arroba",
        "password": "corta",
        "display_name": "",
        "terms_accepted": False,
        "adult_confirmed": True,
    }
    response = client.post("/auth/register", json=payload)
    assert response.status_code == 422
    messages = [item["msg"] for item in response.json()["detail"]]
    assert "Contraseña: tiene que tener al menos 12 caracteres." in messages
    assert "Alias: tiene que tener al menos 2 caracteres." in messages
    assert "Tenés que aceptar las normas para crear la cuenta." in messages
    assert "Correo: revisá que esté bien escrito." in messages
    response = client.post(
        "/auth/register",
        json={**payload, "email": "ok@example.com", "display_name": "mab102680"},
    )
    messages = [item["msg"] for item in response.json()["detail"]]
    assert any(m.startswith("Alias: no puede tener 6 o más números") for m in messages)
