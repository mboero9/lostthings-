from io import BytesIO
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response, UploadFile
from PIL import Image, ImageOps, UnidentifiedImageError

from .db import connection
from .schemas import Category, PostInput, ReportInput
from .security import authenticate, decrypt, encrypt, limit, moderator, remote, verified

router = APIRouter(tags=["posts"])
Image.MAX_IMAGE_PIXELS = 16_000_000

PUBLIC_COLUMNS = """p.id,p.publisher_id,p.kind,p.category,p.title,p.description,p.occurred_on,
 p.status,p.created_at,ST_Y(p.public_location::geometry) AS latitude,
 ST_X(p.public_location::geometry) AS longitude,
 COALESCE((SELECT json_agg(ph.id ORDER BY ph.created_at) FROM photos ph WHERE ph.post_id=p.id),'[]') AS photo_ids"""


@router.get("/posts")
def nearby(
    request: Request,
    latitude: float = Query(ge=-80, le=80),
    longitude: float = Query(ge=-180, le=180),
    radius_m: int = Query(2000, ge=500, le=20000),
    category: Category | None = None,
    kind: str | None = Query(None, pattern="^(lost|found)$"),
    offset: int = Query(0, ge=0, le=500),
    conn=Depends(connection),
):
    limit("nearby:" + remote(request), 60, 60)
    # Search ONLY the public representative point: the hidden point never affects results.
    rows = conn.execute(
        f"""SELECT {PUBLIC_COLUMNS} FROM posts p
      WHERE p.status='active' AND p.expires_at>now()
      AND ST_DWithin(p.public_location,
          ST_SetSRID(ST_MakePoint(%s,%s),4326)::geography,%s)
      AND (%s::text IS NULL OR p.category=%s) AND (%s::text IS NULL OR p.kind=%s)
      ORDER BY p.created_at DESC,p.id LIMIT 30 OFFSET %s""",
        (longitude, latitude, radius_m, category, category, kind, kind, offset),
    ).fetchall()
    return {
        "items": rows,
        "next_offset": offset + 30 if len(rows) == 30 and offset < 500 else None,
        "location_accuracy": "approximate",
        "uncertainty_m": 400,
    }


@router.get("/me/posts")
def own_posts(user=Depends(authenticate), conn=Depends(connection)):
    return conn.execute(
        f"SELECT {PUBLIC_COLUMNS} FROM posts p WHERE publisher_id=%s ORDER BY created_at DESC LIMIT 100",
        (user["id"],),
    ).fetchall()


@router.get("/posts/{post_id}")
def public_post(post_id: UUID, request: Request, conn=Depends(connection)):
    limit("post-read:" + remote(request), 90, 60)
    row = conn.execute(
        f"""SELECT {PUBLIC_COLUMNS} FROM posts p WHERE p.id=%s
      AND p.status='active' AND expires_at>now()""",
        (post_id,),
    ).fetchone()
    if not row:
        raise HTTPException(404, "Publicación no disponible")
    return row


@router.post("/posts", status_code=201)
def create_post(data: PostInput, user=Depends(verified), conn=Depends(connection)):
    limit("publish:" + str(user["id"]), 10, 86400)
    row = conn.execute(
        """INSERT INTO posts(publisher_id,kind,category,title,description,
      occurred_on,public_location,exact_location_cipher)
      VALUES(%s,%s,%s,%s,%s,%s,
        ST_Transform(ST_SnapToGrid(ST_Transform(ST_SetSRID(ST_MakePoint(%s,%s),4326),3857),500),4326)::geography,%s)
      RETURNING id,status""",
        (
            user["id"],
            data.kind,
            data.category,
            data.title,
            data.description,
            data.occurred_on,
            data.longitude,
            data.latitude,
            encrypt({"latitude": data.latitude, "longitude": data.longitude}),
        ),
    ).fetchone()
    return row


@router.get("/posts/{post_id}/private-location")
def private_location(post_id: UUID, user=Depends(verified), conn=Depends(connection)):
    row = conn.execute(
        "SELECT exact_location_cipher FROM posts WHERE id=%s AND publisher_id=%s",
        (post_id, user["id"]),
    ).fetchone()
    if not row or not row["exact_location_cipher"]:
        raise HTTPException(404, "Ubicación no disponible")
    # Only the author can retrieve their original pin. Never disclosed to claimants.
    return decrypt(row["exact_location_cipher"])


@router.delete("/posts/{post_id}", status_code=204)
def delete_post(post_id: UUID, user=Depends(verified), conn=Depends(connection)):
    row = conn.execute(
        "DELETE FROM posts WHERE id=%s AND publisher_id=%s RETURNING id", (post_id, user["id"])
    ).fetchone()
    if not row:
        raise HTTPException(404, "Publicación no disponible")


@router.post("/posts/{post_id}/photos", status_code=201)
async def upload_photo(
    post_id: UUID, file: UploadFile, user=Depends(verified), conn=Depends(connection)
):
    limit("photos:" + str(user["id"]), 20, 3600)
    row = conn.execute(
        "SELECT * FROM posts WHERE id=%s AND publisher_id=%s FOR UPDATE", (post_id, user["id"])
    ).fetchone()
    if not row:
        raise HTTPException(404, "Publicación no disponible")
    if row["category"] == "documents":
        raise HTTPException(
            422, "Para documentos no se admiten fotos. Usá una descripción sin datos personales."
        )
    if row["status"] not in ("pending", "active"):
        raise HTTPException(409, "No se pueden agregar fotos en este estado")
    count = conn.execute(
        "SELECT count(*) AS n FROM photos WHERE post_id=%s", (post_id,)
    ).fetchone()["n"]
    if count >= 3:
        raise HTTPException(422, "Máximo tres fotos por publicación")
    raw = await file.read(4_000_001)
    if len(raw) > 4_000_000:
        raise HTTPException(413, "Máximo 4 MB por foto")
    try:
        with Image.open(BytesIO(raw)) as img:
            if img.format not in ("JPEG", "PNG", "WEBP"):
                raise ValueError()
            img.load()
            img = ImageOps.exif_transpose(img).convert("RGB")
            img.thumbnail((1280, 1280))
            # Copy pixels into a fresh image: remove EXIF, ICC, GPS and embedded metadata.
            clean = Image.new("RGB", img.size)
            clean.paste(img)
            out = BytesIO()
            clean.save(out, "JPEG", quality=80)
    except (
        UnidentifiedImageError,
        OSError,
        ValueError,
        Image.DecompressionBombError,
        Image.DecompressionBombWarning,
    ):
        raise HTTPException(422, "Imagen inválida o demasiado grande") from None
    result = conn.execute(
        "INSERT INTO photos(post_id,data) VALUES(%s,%s) RETURNING id", (post_id, out.getvalue())
    ).fetchone()
    conn.execute("UPDATE posts SET status='pending',updated_at=now() WHERE id=%s", (post_id,))
    return result


@router.get("/photos/{photo_id}")
def photo(photo_id: UUID, request: Request, conn=Depends(connection)):
    limit("photo-read:" + remote(request), 120, 60)
    row = conn.execute(
        """SELECT ph.data FROM photos ph JOIN posts p ON p.id=ph.post_id
      WHERE ph.id=%s AND p.status='active' AND p.expires_at>now()""",
        (photo_id,),
    ).fetchone()
    if not row:
        raise HTTPException(404, "Foto no disponible")
    return Response(
        bytes(row["data"]), media_type="image/jpeg", headers={"Cache-Control": "no-store"}
    )


@router.get("/moderation/photos/{photo_id}")
def moderation_photo(photo_id: UUID, user=Depends(moderator), conn=Depends(connection)):
    row = conn.execute("SELECT data FROM photos WHERE id=%s", (photo_id,)).fetchone()
    if not row:
        raise HTTPException(404, "Foto no disponible")
    return Response(
        bytes(row["data"]), media_type="image/jpeg", headers={"Cache-Control": "no-store"}
    )


@router.post("/posts/{post_id}/reports", status_code=201)
def report_post(post_id: UUID, data: ReportInput, user=Depends(verified), conn=Depends(connection)):
    limit("report:" + str(user["id"]), 10, 3600)
    post = conn.execute("SELECT id FROM posts WHERE id=%s", (post_id,)).fetchone()
    if not post:
        raise HTTPException(404, "Publicación no disponible")
    return conn.execute(
        """INSERT INTO reports(reporter_id,post_id,reason,detail_cipher)
      VALUES(%s,%s,%s,%s) RETURNING id""",
        (user["id"], post_id, data.reason, encrypt(data.detail)),
    ).fetchone()


@router.post("/users/{user_id}/block", status_code=204)
def block(user_id: UUID, user=Depends(verified), conn=Depends(connection)):
    if user_id == user["id"]:
        raise HTTPException(422, "No podés bloquearte")
    if not conn.execute("SELECT id FROM users WHERE id=%s", (user_id,)).fetchone():
        raise HTTPException(404, "Usuario no disponible")
    conn.execute(
        "INSERT INTO blocks(blocker_id,blocked_id) VALUES(%s,%s) ON CONFLICT DO NOTHING",
        (user["id"], user_id),
    )
