from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query

from .db import connection
from .schemas import ClaimInput, MessageInput, ReportInput
from .security import authenticate, blocked, decrypt, encrypt, limit, verified

router = APIRouter(tags=["claims and messages"])


def thread(conn, claim_id, user, lock=False):
    claim = conn.execute(
        """SELECT c.*,p.publisher_id,p.status AS post_status,p.title,p.kind
      FROM claims c JOIN posts p ON p.id=c.post_id WHERE c.id=%s"""
        + (" FOR UPDATE OF c" if lock else ""),
        (claim_id,),
    ).fetchone()
    if not claim or user["id"] not in (claim["claimant_id"], claim["publisher_id"]):
        raise HTTPException(404, "Conversación no disponible")
    if blocked(conn, claim["claimant_id"], claim["publisher_id"]):
        raise HTTPException(403, "Interacción bloqueada")
    return claim


@router.post("/posts/{post_id}/claims", status_code=201)
def create_claim(post_id: UUID, data: ClaimInput, user=Depends(verified), conn=Depends(connection)):
    limit("claims:" + str(user["id"]), 10, 86400)
    post = conn.execute("SELECT * FROM posts WHERE id=%s FOR UPDATE", (post_id,)).fetchone()
    if not post or post["status"] != "active":
        raise HTTPException(404, "Publicación no disponible")
    if post["publisher_id"] == user["id"]:
        raise HTTPException(422, "No podés reclamar tu propia publicación")
    if blocked(conn, post["publisher_id"], user["id"]):
        raise HTTPException(403, "Interacción bloqueada")
    row = conn.execute(
        """INSERT INTO claims(post_id,claimant_id,proof_cipher) VALUES(%s,%s,%s)
      ON CONFLICT(post_id,claimant_id) DO NOTHING RETURNING id""",
        (post_id, user["id"], encrypt(data.proof)),
    ).fetchone()
    if not row:
        row = conn.execute(
            "SELECT id FROM claims WHERE post_id=%s AND claimant_id=%s", (post_id, user["id"])
        ).fetchone()
    return row


@router.get("/me/claims")
def my_claims(user=Depends(authenticate), conn=Depends(connection)):
    rows = conn.execute(
        """SELECT c.id,c.post_id,c.claimant_id,c.status,c.created_at,c.proof_cipher,
      p.publisher_id,p.kind,p.title,r.id AS return_id,r.owner_id,r.finder_id,
      r.owner_confirmed,r.finder_confirmed,r.reward_status
      FROM claims c JOIN posts p ON p.id=c.post_id LEFT JOIN returns r ON r.claim_id=c.id
      WHERE (c.claimant_id=%s OR p.publisher_id=%s)
      AND NOT EXISTS(SELECT 1 FROM blocks b WHERE
        (b.blocker_id=c.claimant_id AND b.blocked_id=p.publisher_id)
        OR (b.blocker_id=p.publisher_id AND b.blocked_id=c.claimant_id))
      ORDER BY c.created_at DESC LIMIT 100""",
        (user["id"], user["id"]),
    ).fetchall()
    for row in rows:
        cipher = row.pop("proof_cipher")
        row["proof"] = decrypt(cipher) if cipher else "Prueba eliminada por política de retención"
    return rows


@router.post("/claims/{claim_id}/accept")
def accept_claim(claim_id: UUID, user=Depends(verified), conn=Depends(connection)):
    claim = thread(conn, claim_id, user)
    if claim["publisher_id"] != user["id"]:
        raise HTTPException(403, "Sólo quien publicó puede aceptar")
    # Serialize accepts for all claims of this post; the partial unique index is a second guard.
    post = conn.execute(
        "SELECT * FROM posts WHERE id=%s FOR UPDATE", (claim["post_id"],)
    ).fetchone()
    if claim["status"] == "accepted":
        return conn.execute("SELECT id FROM returns WHERE claim_id=%s", (claim_id,)).fetchone()
    if post["status"] != "active" or claim["status"] != "pending":
        raise HTTPException(409, "La publicación ya no acepta reclamos")
    conn.execute(
        "UPDATE claims SET status='rejected' WHERE post_id=%s AND id<>%s", (post["id"], claim_id)
    )
    conn.execute("UPDATE claims SET status='accepted' WHERE id=%s", (claim_id,))
    conn.execute("UPDATE posts SET status='matched',updated_at=now() WHERE id=%s", (post["id"],))
    owner = claim["claimant_id"] if post["kind"] == "found" else post["publisher_id"]
    finder = post["publisher_id"] if post["kind"] == "found" else claim["claimant_id"]
    return conn.execute(
        "INSERT INTO returns(post_id,claim_id,owner_id,finder_id) VALUES(%s,%s,%s,%s) RETURNING id",
        (post["id"], claim_id, owner, finder),
    ).fetchone()


@router.post("/claims/{claim_id}/reject", status_code=204)
def reject_claim(claim_id: UUID, user=Depends(verified), conn=Depends(connection)):
    claim = thread(conn, claim_id, user, lock=True)
    if claim["publisher_id"] != user["id"]:
        raise HTTPException(403, "Sólo quien publicó puede rechazar")
    if claim["status"] != "pending":
        raise HTTPException(409, "El reclamo ya fue resuelto")
    conn.execute("UPDATE claims SET status='rejected' WHERE id=%s", (claim_id,))


@router.get("/claims/{claim_id}/messages")
def messages(
    claim_id: UUID,
    after: UUID | None = None,
    take: int = Query(50, ge=1, le=100),
    user=Depends(verified),
    conn=Depends(connection),
):
    thread(conn, claim_id, user)
    limit("messages-read:" + str(user["id"]), 120, 60)
    if (
        after
        and not conn.execute(
            "SELECT id FROM messages WHERE id=%s AND claim_id=%s", (after, claim_id)
        ).fetchone()
    ):
        raise HTTPException(422, "Cursor inválido")
    rows = conn.execute(
        """SELECT id,sender_id,body_cipher,created_at FROM messages
      WHERE claim_id=%s AND (%s::uuid IS NULL OR (created_at,id)>
        (SELECT created_at,id FROM messages WHERE id=%s))
      ORDER BY created_at,id LIMIT %s""",
        (claim_id, after, after, take),
    ).fetchall()
    for row in rows:
        row["body"] = decrypt(row.pop("body_cipher"))
    return rows


@router.post("/claims/{claim_id}/messages", status_code=201)
def send_message(
    claim_id: UUID, data: MessageInput, user=Depends(verified), conn=Depends(connection)
):
    limit("messages-send:" + str(user["id"]), 30, 60)
    claim = thread(conn, claim_id, user)
    if claim["status"] == "rejected" or claim["post_status"] in ("hidden", "expired", "pending"):
        raise HTTPException(409, "Conversación cerrada")
    return conn.execute(
        "INSERT INTO messages(claim_id,sender_id,body_cipher) VALUES(%s,%s,%s) RETURNING id",
        (claim_id, user["id"], encrypt(data.body)),
    ).fetchone()


@router.post("/claims/{claim_id}/reports", status_code=201)
def report_thread(
    claim_id: UUID, data: ReportInput, user=Depends(verified), conn=Depends(connection)
):
    limit("report:" + str(user["id"]), 10, 3600)
    # Allow reporting even after blocking; authorization still checks both participants.
    claim = conn.execute(
        """SELECT c.post_id,c.claimant_id,p.publisher_id FROM claims c
      JOIN posts p ON p.id=c.post_id WHERE c.id=%s""",
        (claim_id,),
    ).fetchone()
    if not claim or user["id"] not in (claim["claimant_id"], claim["publisher_id"]):
        raise HTTPException(404, "Conversación no disponible")
    return conn.execute(
        """INSERT INTO reports(reporter_id,post_id,claim_id,reason,detail_cipher)
      VALUES(%s,%s,%s,%s,%s) RETURNING id""",
        (user["id"], claim["post_id"], claim_id, data.reason, encrypt(data.detail)),
    ).fetchone()


@router.post("/returns/{return_id}/confirm")
def confirm_return(return_id: UUID, user=Depends(verified), conn=Depends(connection)):
    record = conn.execute("SELECT * FROM returns WHERE id=%s FOR UPDATE", (return_id,)).fetchone()
    if not record or user["id"] not in (record["owner_id"], record["finder_id"]):
        raise HTTPException(404, "Devolución no disponible")
    if blocked(conn, record["owner_id"], record["finder_id"]):
        raise HTTPException(403, "Interacción bloqueada")
    post = conn.execute("SELECT status FROM posts WHERE id=%s", (record["post_id"],)).fetchone()
    if post["status"] not in ("matched", "returned"):
        raise HTTPException(409, "La publicación está en revisión")
    column = "owner_confirmed" if user["id"] == record["owner_id"] else "finder_confirmed"
    # Column is a constant selected by the server, never input SQL.
    conn.execute(f"UPDATE returns SET {column}=true WHERE id=%s", (return_id,))
    result = conn.execute(
        """UPDATE returns SET reward_status='pending',completed_at=now()
      WHERE id=%s AND owner_confirmed AND finder_confirmed AND reward_status='awaiting'
      RETURNING id""",
        (return_id,),
    ).fetchone()
    if result:
        conn.execute(
            "UPDATE posts SET status='returned',updated_at=now() WHERE id=%s", (record["post_id"],)
        )
    return {
        "both_confirmed": bool(result) or bool(record["completed_at"]),
        "points": "subject_to_review",
    }
