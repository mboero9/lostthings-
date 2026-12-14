from fastapi import APIRouter, Depends, HTTPException, Path, Request

from .db import connection
from .security import digest, limit, remote

router = APIRouter(tags=["drafts"])


@router.get("/drafts/{token}")
def read_draft(
    request: Request,
    token: str = Path(min_length=20, max_length=64, pattern=r"^[A-Za-z0-9_-]+$"),
    conn=Depends(connection),
):
    """Borrador preparado por un asistente de IA. Quien tiene el enlace lo revisa y publica."""
    limit("draft-read:" + remote(request), 60, 60)
    row = conn.execute(
        """SELECT kind,category,title,description,occurred_on,place,latitude,longitude,expires_at
      FROM post_drafts WHERE token_hash=%s AND expires_at>now()""",
        (digest(token),),
    ).fetchone()
    if not row:
        raise HTTPException(404, "El borrador venció o no existe. Pedile a tu asistente uno nuevo.")
    return row
