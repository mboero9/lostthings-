from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException

from .db import connection
from .posts import PUBLIC_COLUMNS
from .schemas import DecisionInput, RewardDecision
from .security import decrypt, moderator

router = APIRouter(prefix="/moderation", tags=["moderation"])


def audit(conn, actor, action, target, reason):
    conn.execute(
        "INSERT INTO audit_log(actor_id,action,target_id,reason) VALUES(%s,%s,%s,%s)",
        (actor, action, target, reason),
    )


@router.get("/posts")
def pending_posts(user=Depends(moderator), conn=Depends(connection)):
    return conn.execute(f"""SELECT {PUBLIC_COLUMNS} FROM posts p WHERE p.status='pending'
      OR EXISTS(SELECT 1 FROM reports r WHERE r.post_id=p.id AND r.status='open')
      ORDER BY p.created_at LIMIT 100""").fetchall()


@router.post("/posts/{post_id}")
def review_post(
    post_id: UUID, data: DecisionInput, user=Depends(moderator), conn=Depends(connection)
):
    post = conn.execute("SELECT * FROM posts WHERE id=%s FOR UPDATE", (post_id,)).fetchone()
    if not post:
        raise HTTPException(404, "Publicación no disponible")
    if post["publisher_id"] == user["id"]:
        raise HTTPException(403, "Otra persona debe revisar tu publicación")
    if data.action == "hide":
        status = "hidden"
    else:
        record = conn.execute(
            "SELECT completed_at FROM returns WHERE post_id=%s", (post_id,)
        ).fetchone()
        status = ("returned" if record["completed_at"] else "matched") if record else "active"
    conn.execute("UPDATE posts SET status=%s,updated_at=now() WHERE id=%s", (status, post_id))
    conn.execute("UPDATE reports SET status='resolved' WHERE post_id=%s", (post_id,))
    audit(conn, user["id"], "post_" + data.action, post_id, data.reason)
    return {"status": status}


@router.get("/reports")
def reports(user=Depends(moderator), conn=Depends(connection)):
    rows = conn.execute("""SELECT id,post_id,claim_id,reason,detail_cipher,created_at FROM reports
      WHERE status='open' ORDER BY created_at LIMIT 100""").fetchall()
    for row in rows:
        row["detail"] = decrypt(row.pop("detail_cipher"))
    return rows


@router.get("/reports/{report_id}/evidence")
def evidence(report_id: UUID, user=Depends(moderator), conn=Depends(connection)):
    report = conn.execute(
        "SELECT claim_id FROM reports WHERE id=%s AND status='open'", (report_id,)
    ).fetchone()
    if not report or not report["claim_id"]:
        raise HTTPException(404, "Sin conversación reportada")
    rows = conn.execute(
        "SELECT id,sender_id,body_cipher,created_at FROM messages WHERE claim_id=%s ORDER BY created_at LIMIT 200",
        (report["claim_id"],),
    ).fetchall()
    for row in rows:
        row["body"] = decrypt(row.pop("body_cipher"))
    audit(
        conn, user["id"], "reported_conversation_read", report_id, "Lectura de evidencia reportada"
    )
    return rows


@router.get("/returns")
def pending_rewards(user=Depends(moderator), conn=Depends(connection)):
    return conn.execute("""SELECT r.id,r.post_id,r.owner_id,r.finder_id,r.completed_at,p.title,
      (SELECT count(*) FROM returns h WHERE h.finder_id=r.finder_id AND h.owner_id=r.owner_id
       AND h.reward_status='approved') AS prior_pair_rewards
      FROM returns r JOIN posts p ON p.id=r.post_id WHERE r.reward_status='pending'
      ORDER BY r.completed_at LIMIT 100""").fetchall()


@router.post("/returns/{return_id}")
def review_reward(
    return_id: UUID, data: RewardDecision, user=Depends(moderator), conn=Depends(connection)
):
    record = conn.execute("SELECT * FROM returns WHERE id=%s FOR UPDATE", (return_id,)).fetchone()
    if not record:
        raise HTTPException(404, "Devolución no disponible")
    if user["id"] in (record["finder_id"], record["owner_id"]):
        raise HTTPException(403, "Otra persona debe revisar esta devolución")
    if record["reward_status"] != "pending":
        raise HTTPException(409, "La devolución ya fue revisada o no está confirmada")
    if data.action == "approve":
        post = conn.execute("SELECT status FROM posts WHERE id=%s", (record["post_id"],)).fetchone()
        if (
            post["status"] != "returned"
            or conn.execute(
                "SELECT id FROM reports WHERE post_id=%s AND status='open'", (record["post_id"],)
            ).fetchone()
        ):
            raise HTTPException(409, "Resolvé primero los reportes de la publicación")
        conn.execute("SELECT id FROM users WHERE id=%s FOR UPDATE", (record["finder_id"],))
        earned = conn.execute(
            """SELECT COALESCE(sum(delta),0) AS n FROM points_ledger
          WHERE user_id=%s AND delta>0 AND created_at>now()-interval '7 days'""",
            (record["finder_id"],),
        ).fetchone()["n"]
        if earned >= 300:
            raise HTTPException(409, "Límite alcanzado: tres devoluciones premiadas por semana")
        repeated = conn.execute(
            """SELECT id FROM returns WHERE finder_id=%s AND owner_id=%s
          AND reward_status='approved' AND completed_at>now()-interval '30 days'""",
            (record["finder_id"], record["owner_id"]),
        ).fetchone()
        if repeated:
            raise HTTPException(409, "La misma pareja ya recibió puntos este mes")
        conn.execute(
            "INSERT INTO points_ledger(user_id,delta,return_id) VALUES(%s,100,%s)",
            (record["finder_id"], return_id),
        )
    state = "approved" if data.action == "approve" else "rejected"
    conn.execute("UPDATE returns SET reward_status=%s WHERE id=%s", (state, return_id))
    audit(conn, user["id"], "reward_" + data.action, return_id, data.reason)
    return {"status": state}
