import hashlib
import hmac
import json
import re
import secrets
from datetime import datetime, timedelta, timezone
from uuid import UUID, uuid4

import jwt
from cryptography.fernet import Fernet
from fastapi import Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pwdlib import PasswordHash

from .config import settings
from .db import connection, transaction

passwords = PasswordHash.recommended()
dummy_hash = passwords.hash(secrets.token_urlsafe(32))
bearer = HTTPBearer(auto_error=False)
# Deliberately conservative: content with sensitive data goes back to the author.
SENSITIVE = re.compile(r"(?:\d[\s.\-]*){6,}|[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}|https?://|www\.", re.I)


def public_text(value: str):
    if not value.strip():
        raise ValueError("El texto no puede estar vacío")
    if SENSITIVE.search(value):
        raise ValueError("Quitá documentos, teléfonos, correos y enlaces del texto público")
    return value.strip()


def encrypt(value):
    return Fernet(settings().encryption_key.encode()).encrypt(json.dumps(value).encode()).decode()


def decrypt(value):
    return json.loads(Fernet(settings().encryption_key.encode()).decrypt(value.encode()))


def digest(value: str):
    return hashlib.sha256(value.encode()).hexdigest()


def session_token(conn, user_id):
    jti = uuid4()
    now = datetime.now(timezone.utc)
    expires = now + timedelta(minutes=30)
    conn.execute(
        "INSERT INTO auth_sessions(id,user_id,expires_at) VALUES (%s,%s,%s)",
        (jti, user_id, expires),
    )
    return jwt.encode(
        {
            "sub": str(user_id),
            "jti": str(jti),
            "iat": now,
            "exp": expires,
            "iss": "lost-things",
            "aud": "lost-things-client",
        },
        settings().jwt_secret,
        algorithm="HS256",
    )


def authenticate(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer), conn=Depends(connection)
):
    if not credentials:
        raise HTTPException(401, "Iniciá sesión")
    try:
        payload = jwt.decode(
            credentials.credentials,
            settings().jwt_secret,
            algorithms=["HS256"],
            issuer="lost-things",
            audience="lost-things-client",
            options={"require": ["exp", "iat", "sub", "jti", "iss", "aud"]},
        )
        user_id, session_id = UUID(payload["sub"]), UUID(payload["jti"])
    except (jwt.InvalidTokenError, ValueError, KeyError):
        raise HTTPException(401, "Sesión inválida o vencida") from None
    user = conn.execute(
        """SELECT u.*,s.id AS session_id FROM users u
      JOIN auth_sessions s ON s.user_id=u.id
      WHERE u.id=%s AND s.id=%s AND s.expires_at>now() AND u.deleted_at IS NULL""",
        (user_id, session_id),
    ).fetchone()
    if not user:
        raise HTTPException(401, "Sesión inválida o vencida")
    return user


def verified(user=Depends(authenticate)):
    if not user["email_verified_at"]:
        raise HTTPException(403, "Verificá tu correo primero")
    return user


def moderator(user=Depends(verified)):
    if user["role"] not in ("moderator", "admin"):
        raise HTTPException(403, "Acceso de moderación requerido")
    return user


def administrator(user=Depends(moderator)):
    if user["role"] != "admin":
        raise HTTPException(403, "Acceso de administración requerido")
    return user


def limit(key: str, maximum: int, seconds: int):
    # Separate committed transaction: rejected requests still count.
    if not settings().rate_limits_enabled:
        return
    hashed = hmac.new(settings().jwt_secret.encode(), key.encode(), hashlib.sha256).hexdigest()
    with transaction() as conn:
        count = conn.execute(
            """INSERT INTO rate_buckets(key,bucket,hits)
          VALUES (%s,floor(extract(epoch FROM now())/%s)::bigint,1)
          ON CONFLICT(key,bucket) DO UPDATE SET hits=rate_buckets.hits+1 RETURNING hits""",
            (hashed, seconds),
        ).fetchone()["hits"]
    if count > maximum:
        raise HTTPException(
            429, "Demasiados intentos. Probá más tarde.", headers={"Retry-After": str(seconds)}
        )


def remote(request: Request):
    # Do not trust caller-supplied X-Forwarded-For. Configure a trusted proxy at deployment.
    return request.client.host if request.client else "unknown"


def blocked(conn, a, b):
    return (
        conn.execute(
            """SELECT 1 FROM blocks WHERE
      (blocker_id=%s AND blocked_id=%s) OR (blocker_id=%s AND blocked_id=%s)""",
            (a, b, b, a),
        ).fetchone()
        is not None
    )
