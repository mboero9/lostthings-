from fastapi import APIRouter, Depends, HTTPException, Request

from .db import connection
from .mail import send_code
from .schemas import DeleteInput, EmailInput, Login, Register, ResetInput, TokenInput
from .security import authenticate, digest, dummy_hash, limit, passwords, remote, session_token

router = APIRouter(prefix="/auth", tags=["authentication"])


@router.post("/register", status_code=202)
def register(data: Register, request: Request, conn=Depends(connection)):
    limit("register:" + remote(request), 5, 3600)
    email = data.email.lower()
    # Generic response also when the account already exists.
    row = conn.execute(
        """INSERT INTO users(email,display_name,password_hash,adult_confirmed)
      VALUES(%s,%s,%s,true) ON CONFLICT(email) DO NOTHING RETURNING id""",
        (email, data.display_name, passwords.hash(data.password)),
    ).fetchone()
    if row:
        send_code(conn, row["id"], email, "verify")
    return {"message": "Si corresponde, recibirás un correo de verificación."}


@router.post("/login")
def login(data: Login, request: Request, conn=Depends(connection)):
    limit("login-ip:" + remote(request), 20, 900)
    limit("login-account:" + data.email.lower(), 10, 900)
    user = conn.execute(
        "SELECT * FROM users WHERE email=%s AND deleted_at IS NULL", (data.email.lower(),)
    ).fetchone()
    correct = passwords.verify(data.password, user["password_hash"] if user else dummy_hash)
    if not user or not correct:
        raise HTTPException(401, "Correo o contraseña incorrectos")
    return {
        "access_token": session_token(conn, user["id"]),
        "token_type": "bearer",
        "expires_in": 1800,
    }


@router.post("/verify")
def verify(data: TokenInput, request: Request, conn=Depends(connection)):
    limit("verify:" + remote(request), 20, 900)
    row = conn.execute(
        """UPDATE email_tokens SET used_at=now()
      WHERE token_hash=%s AND purpose='verify' AND used_at IS NULL AND expires_at>now()
      RETURNING user_id""",
        (digest(data.token),),
    ).fetchone()
    if not row:
        raise HTTPException(400, "Código inválido o vencido")
    conn.execute("UPDATE users SET email_verified_at=now() WHERE id=%s", (row["user_id"],))
    return {"message": "Correo verificado. Ya podés publicar y reclamar."}


@router.post("/resend", status_code=202)
def resend(data: EmailInput, request: Request, conn=Depends(connection)):
    limit("resend-ip:" + remote(request), 5, 3600)
    limit("resend-email:" + data.email.lower(), 3, 3600)
    user = conn.execute(
        "SELECT id FROM users WHERE email=%s AND email_verified_at IS NULL", (data.email.lower(),)
    ).fetchone()
    if user:
        send_code(conn, user["id"], data.email.lower(), "verify")
    return {"message": "Si corresponde, recibirás un correo."}


@router.post("/forgot", status_code=202)
def forgot(data: EmailInput, request: Request, conn=Depends(connection)):
    limit("forgot-ip:" + remote(request), 5, 3600)
    limit("forgot-email:" + data.email.lower(), 3, 3600)
    user = conn.execute(
        "SELECT id FROM users WHERE email=%s AND deleted_at IS NULL", (data.email.lower(),)
    ).fetchone()
    if user:
        send_code(conn, user["id"], data.email.lower(), "reset")
    return {"message": "Si corresponde, recibirás un correo."}


@router.post("/reset")
def reset(data: ResetInput, request: Request, conn=Depends(connection)):
    limit("reset:" + remote(request), 20, 900)
    row = conn.execute(
        """UPDATE email_tokens SET used_at=now()
      WHERE token_hash=%s AND purpose='reset' AND used_at IS NULL AND expires_at>now()
      RETURNING user_id""",
        (digest(data.token),),
    ).fetchone()
    if not row:
        raise HTTPException(400, "Código inválido o vencido")
    conn.execute(
        "UPDATE users SET password_hash=%s WHERE id=%s",
        (passwords.hash(data.password), row["user_id"]),
    )
    conn.execute("DELETE FROM auth_sessions WHERE user_id=%s", (row["user_id"],))
    return {"message": "Contraseña actualizada. Iniciá sesión nuevamente."}


@router.post("/logout", status_code=204)
def logout(user=Depends(authenticate), conn=Depends(connection)):
    conn.execute("DELETE FROM auth_sessions WHERE id=%s", (user["session_id"],))


@router.get("/me")
def me(user=Depends(authenticate), conn=Depends(connection)):
    balance = conn.execute(
        "SELECT COALESCE(sum(delta),0) AS balance FROM points_ledger WHERE user_id=%s",
        (user["id"],),
    ).fetchone()["balance"]
    return {
        "id": user["id"],
        "email": user["email"],
        "display_name": user["display_name"],
        "verified": bool(user["email_verified_at"]),
        "role": user["role"],
        "points": balance,
    }


@router.delete("/me", status_code=204)
def delete_account(data: DeleteInput, user=Depends(authenticate), conn=Depends(connection)):
    limit("delete:" + str(user["id"]), 5, 900)
    if not passwords.verify(data.password, user["password_hash"]):
        raise HTTPException(401, "Contraseña incorrecta")
    # Remove authored content and private evidence; retain only anonymous transaction totals.
    conn.execute("DELETE FROM posts WHERE publisher_id=%s", (user["id"],))
    conn.execute("DELETE FROM claims WHERE claimant_id=%s", (user["id"],))
    conn.execute("DELETE FROM messages WHERE sender_id=%s", (user["id"],))
    conn.execute("DELETE FROM reports WHERE reporter_id=%s", (user["id"],))
    conn.execute(
        """UPDATE redemptions SET status='cancelled',code_cipher='',
      idempotency_key=id::text WHERE user_id=%s AND status='issued'""",
        (user["id"],),
    )
    conn.execute(
        "UPDATE redemptions SET code_cipher='',idempotency_key=id::text WHERE user_id=%s",
        (user["id"],),
    )
    conn.execute("DELETE FROM users WHERE id=%s", (user["id"],))
