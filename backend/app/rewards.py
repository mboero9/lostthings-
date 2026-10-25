import secrets
from datetime import datetime, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException

from .db import connection
from .schemas import ConsumeInput, CouponInput, PartnerInput, RedemptionInput
from .security import administrator, decrypt, digest, encrypt, limit, verified

router = APIRouter(tags=["partners and rewards"])


@router.get("/coupons")
def coupons(conn=Depends(connection)):
    return conn.execute("""SELECT c.id,c.partner_id,c.title,c.terms,c.points_cost,c.stock,c.expires_at,p.name AS partner
      FROM coupons c JOIN partners p ON p.id=c.partner_id
      WHERE c.active AND p.active AND c.stock>0 AND c.expires_at>now()
      ORDER BY c.points_cost,c.id LIMIT 100""").fetchall()


@router.post("/admin/partners", status_code=201)
def create_partner(data: PartnerInput, user=Depends(administrator), conn=Depends(connection)):
    return conn.execute(
        "INSERT INTO partners(name) VALUES(%s) RETURNING id", (data.name,)
    ).fetchone()


@router.post("/admin/coupons", status_code=201)
def create_coupon(data: CouponInput, user=Depends(administrator), conn=Depends(connection)):
    if data.expires_at.tzinfo is None or data.expires_at <= datetime.now(timezone.utc):
        raise HTTPException(422, "El vencimiento debe ser futuro e incluir zona horaria")
    if not conn.execute(
        "SELECT id FROM partners WHERE id=%s AND active", (data.partner_id,)
    ).fetchone():
        raise HTTPException(404, "Empresa no disponible")
    return conn.execute(
        """INSERT INTO coupons(partner_id,title,terms,points_cost,stock,expires_at)
      VALUES(%s,%s,%s,%s,%s,%s) RETURNING id""",
        (data.partner_id, data.title, data.terms, data.points_cost, data.stock, data.expires_at),
    ).fetchone()


@router.post("/coupons/{coupon_id}/redeem", status_code=201)
def redeem(
    coupon_id: UUID, data: RedemptionInput, user=Depends(verified), conn=Depends(connection)
):
    limit("redeem:" + str(user["id"]), 20, 3600)
    # All operations altering this user's balance lock the same user row first.
    conn.execute("SELECT id FROM users WHERE id=%s FOR UPDATE", (user["id"],))
    previous = conn.execute(
        "SELECT * FROM redemptions WHERE user_id=%s AND idempotency_key=%s",
        (user["id"], data.idempotency_key),
    ).fetchone()
    if previous:
        if previous["coupon_id"] != coupon_id:
            raise HTTPException(409, "La clave ya se usó para otro cupón")
        return {
            "id": previous["id"],
            "code": decrypt(previous["code_cipher"]),
            "status": previous["status"],
        }
    coupon = conn.execute(
        """SELECT c.*,p.active AS partner_active FROM coupons c
      JOIN partners p ON p.id=c.partner_id WHERE c.id=%s FOR UPDATE OF c""",
        (coupon_id,),
    ).fetchone()
    if (
        not coupon
        or not coupon["active"]
        or not coupon["partner_active"]
        or coupon["stock"] <= 0
        or coupon["expires_at"] <= datetime.now(timezone.utc)
    ):
        raise HTTPException(409, "El cupón ya no está disponible")
    balance = conn.execute(
        "SELECT COALESCE(sum(delta),0) AS n FROM points_ledger WHERE user_id=%s", (user["id"],)
    ).fetchone()["n"]
    if balance < coupon["points_cost"]:
        raise HTTPException(409, "Puntos insuficientes")
    code = secrets.token_urlsafe(24)
    result = conn.execute(
        """INSERT INTO redemptions(user_id,coupon_id,idempotency_key,code_hash,code_cipher)
      VALUES(%s,%s,%s,%s,%s) RETURNING id""",
        (user["id"], coupon_id, data.idempotency_key, digest(code), encrypt(code)),
    ).fetchone()
    conn.execute("UPDATE coupons SET stock=stock-1 WHERE id=%s", (coupon_id,))
    conn.execute(
        "INSERT INTO points_ledger(user_id,delta,redemption_id) VALUES(%s,%s,%s)",
        (user["id"], -coupon["points_cost"], result["id"]),
    )
    return {"id": result["id"], "code": code, "status": "issued"}


@router.get("/me/redemptions")
def my_redemptions(user=Depends(verified), conn=Depends(connection)):
    rows = conn.execute(
        """SELECT r.id,r.status,r.code_cipher,r.created_at,c.title,c.terms,c.expires_at,p.name AS partner
      FROM redemptions r JOIN coupons c ON c.id=r.coupon_id JOIN partners p ON p.id=c.partner_id
      WHERE r.user_id=%s ORDER BY r.created_at DESC LIMIT 100""",
        (user["id"],),
    ).fetchall()
    for row in rows:
        row["code"] = decrypt(row.pop("code_cipher"))
    return rows


@router.post("/partner/consume")
def consume(data: ConsumeInput, user=Depends(verified), conn=Depends(connection)):
    limit("consume:" + str(user["id"]), 30, 3600)
    if user["role"] != "partner":
        raise HTTPException(403, "Acceso de empresa requerido")
    record = conn.execute(
        """SELECT r.id,r.status,c.partner_id,c.expires_at,c.active,p.active AS partner_active
      FROM redemptions r JOIN coupons c ON c.id=r.coupon_id JOIN partners p ON p.id=c.partner_id
      JOIN partner_members m ON m.partner_id=c.partner_id AND m.user_id=%s
      WHERE r.code_hash=%s FOR UPDATE OF r""",
        (user["id"], digest(data.code)),
    ).fetchone()
    if not record:
        raise HTTPException(404, "Código no disponible para esta empresa")
    if record["status"] == "used":
        raise HTTPException(409, "El código ya fue utilizado")
    if (
        record["status"] != "issued"
        or record["expires_at"] <= datetime.now(timezone.utc)
        or not record["active"]
        or not record["partner_active"]
    ):
        raise HTTPException(409, "Código vencido o cancelado")
    conn.execute("UPDATE redemptions SET status='used',used_at=now() WHERE id=%s", (record["id"],))
    return {"message": "Beneficio validado", "id": record["id"]}
