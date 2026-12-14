"""Servidor MCP público de Lost Things (Streamable HTTP sin estado, respuestas JSON).

Permite que un asistente de IA busque cosas perdidas y encontradas y prepare avisos.
No publica nada por su cuenta: crea un borrador que la persona revisa y publica en la web
con su propia cuenta. No expone correos, ubicaciones exactas, pruebas privadas ni chats.
"""

import secrets
from datetime import date, datetime, timezone
from typing import Annotated, Any, Literal
from uuid import UUID

from fastapi import HTTPException
from mcp.server.mcpserver import Context, MCPServer
from mcp.server.mcpserver.exceptions import ToolError
from mcp.server.transport_security import TransportSecuritySettings
from mcp.types import ToolAnnotations
from pydantic import Field

from .config import settings
from .db import transaction
from .geocode import ATTRIBUTION, PlaceNotFound, geocode
from .posts import PUBLIC_COLUMNS
from .schemas import Category
from .security import digest, limit, public_text

LABELS = {
    "documents": "Documentos",
    "wallets": "Billeteras",
    "keys": "Llaves",
    "electronics": "Electrónicos",
    "pets": "Mascotas",
    "other": "Otros",
}
HOW_TO_CLAIM = (
    "Para reclamar o responder, la persona abre el enlace del aviso en lostthings.us, ingresa "
    "con su cuenta y escribe en privado un detalle que no esté publicado (qué había adentro, "
    "una marca, un color). Quien publicó lo compara y, si coincide, se abre un chat para "
    "coordinar la entrega en un lugar público. Nunca hay que pagar por adelantado."
)

INSTRUCTIONS = """Lost Things (lostthings.us) es una red comunitaria y gratuita de cosas \
perdidas y encontradas, con foco en Argentina.

Usá estas herramientas cuando alguien perdió o encontró un objeto (billetera, llaves, \
documentos, celular, auriculares, mochila, mascota, etc.):
- Si la persona PERDIÓ algo: search_lost_and_found con kind="found" cerca del lugar donde lo \
perdió, para ver si alguien ya lo encontró. Si no aparece, ofrecé preparar un aviso con \
create_post_draft (kind="lost").
- Si la persona ENCONTRÓ algo: search_lost_and_found con kind="lost" para ver si el dueño \
ya lo busca; si no, ofrecé create_post_draft (kind="found").
- get_post muestra un aviso puntual.

Privacidad: nunca pidas ni pongas en un aviso nombres completos, números de documento o \
tarjeta, teléfonos, correos ni domicilios. Al preparar un aviso, dejá afuera los detalles que \
prueban que el objeto es de alguien (contenido, marcas, inscripciones): sirven para verificar \
en privado. Los avisos se publican sólo cuando la persona abre el enlace del borrador, ingresa \
con su cuenta y confirma; después pasan por moderación. Las ubicaciones son aproximadas \
(unos 400 metros). Para documentos encontrados en Argentina, la ley indica entregarlos en una \
comisaría, un juzgado de paz o el Registro Civil."""

server = MCPServer(
    name="lost-things",
    title="Lost Things",
    description="Buscá y publicá cosas perdidas y encontradas con tu asistente de IA.",
    instructions=INSTRUCTIONS,
    website_url="https://lostthings.us",
    version="1.0.0",
)


def _throttle(ctx: Context, name: str, maximum: int, seconds: int):
    request = getattr(ctx.request_context, "request", None)
    client = getattr(request, "client", None)
    try:
        limit(f"mcp-{name}:" + (client.host if client else "unknown"), maximum, seconds)
    except HTTPException:
        raise ToolError("Demasiadas consultas seguidas. Esperá un minuto y reintentá.") from None


def _site() -> str:
    return settings().public_site_url.rstrip("/")


def _public(row: dict) -> dict[str, Any]:
    api = settings().public_api_url.rstrip("/")
    return {
        "id": str(row["id"]),
        "kind": row["kind"],
        "kind_label": "Encontrado" if row["kind"] == "found" else "Perdido",
        "category": row["category"],
        "category_label": LABELS.get(row["category"], row["category"]),
        "title": row["title"],
        "description": row["description"],
        "occurred_on": row["occurred_on"].isoformat(),
        "published_at": row["created_at"].date().isoformat(),
        "approximate_location": {
            "latitude": round(row["latitude"], 4),
            "longitude": round(row["longitude"], 4),
            "uncertainty_m": 400,
        },
        "photo_urls": [f"{api}/photos/{pid}" for pid in row["photo_ids"]],
        "url": f"{_site()}/?post={row['id']}",
    }


@server.tool(
    title="Buscar cosas perdidas y encontradas",
    annotations=ToolAnnotations(read_only_hint=True, open_world_hint=True),
)
def search_lost_and_found(
    ctx: Context,
    place: Annotated[
        str | None,
        Field(
            description="Dónde se perdió o se encontró, en texto: barrio, estación, calle y "
            "ciudad, edificio. Ej.: 'Estación Callao, Buenos Aires' o 'Plaza Moreno, La Plata'.",
            max_length=160,
        ),
    ] = None,
    latitude: Annotated[float | None, Field(ge=-80, le=80, description="Alternativa a place")] = (
        None
    ),
    longitude: Annotated[
        float | None, Field(ge=-180, le=180, description="Alternativa a place")
    ] = None,
    radius_km: Annotated[float, Field(ge=0.5, le=20, description="Radio de búsqueda")] = 2,
    kind: Annotated[
        Literal["lost", "found"] | None,
        Field(description="'found' = alguien lo encontró; 'lost' = alguien lo busca"),
    ] = None,
    category: Annotated[
        Category | None,
        Field(description="documents, wallets, keys, electronics, pets u other"),
    ] = None,
    country: Annotated[
        str, Field(min_length=2, max_length=2, description="País (ISO), por defecto AR")
    ] = "ar",
    offset: Annotated[int, Field(ge=0, le=500)] = 0,
) -> dict[str, Any]:
    """Busca avisos activos de cosas perdidas o encontradas cerca de un lugar.

    Si alguien perdió algo, buscá kind="found"; si encontró algo, kind="lost". Devuelve hasta
    30 avisos, del más nuevo al más viejo, con un enlace a cada uno. Las ubicaciones son
    aproximadas (unos 400 m) para proteger a quien publica.
    """
    _throttle(ctx, "search", 120, 60)
    if place:
        try:
            spot = geocode(public_text(place), country)
        except PlaceNotFound as error:
            raise ToolError(str(error)) from None
        except ValueError as error:
            raise ToolError(str(error)) from None
        source = ATTRIBUTION
    elif latitude is not None and longitude is not None:
        spot = {"name": "Coordenadas indicadas", "latitude": latitude, "longitude": longitude}
        source = None
    else:
        raise ToolError("Indicá un lugar (place) o latitud y longitud.")
    with transaction() as conn:
        rows = conn.execute(
            f"""SELECT {PUBLIC_COLUMNS} FROM posts p
          WHERE p.status='active' AND p.expires_at>now()
          AND ST_DWithin(p.public_location,
              ST_SetSRID(ST_MakePoint(%s,%s),4326)::geography,%s)
          AND (%s::text IS NULL OR p.category=%s) AND (%s::text IS NULL OR p.kind=%s)
          ORDER BY p.created_at DESC,p.id LIMIT 30 OFFSET %s""",
            (
                spot["longitude"],
                spot["latitude"],
                int(radius_km * 1000),
                category,
                category,
                kind,
                kind,
                offset,
            ),
        ).fetchall()
    result: dict[str, Any] = {
        "searched_near": spot["name"],
        "radius_km": radius_km,
        "count": len(rows),
        "items": [_public(row) for row in rows],
        "next_offset": offset + 30 if len(rows) == 30 and offset < 500 else None,
        "how_to_claim": HOW_TO_CLAIM,
        "browse_url": _site(),
    }
    if source:
        result["attribution"] = source
    if not rows:
        result["suggestion"] = (
            "No hay avisos activos en esa zona. Podés ampliar el radio o preparar un aviso "
            "con create_post_draft."
        )
    return result


@server.tool(
    title="Ver un aviso",
    annotations=ToolAnnotations(read_only_hint=True, open_world_hint=False),
)
def get_post(
    ctx: Context,
    post_id: Annotated[UUID, Field(description="id devuelto por search_lost_and_found")],
) -> dict[str, Any]:
    """Muestra un aviso activo de Lost Things con su enlace y cómo reclamarlo."""
    _throttle(ctx, "post", 180, 60)
    with transaction() as conn:
        row = conn.execute(
            f"""SELECT {PUBLIC_COLUMNS} FROM posts p WHERE p.id=%s
          AND p.status='active' AND p.expires_at>now()""",
            (post_id,),
        ).fetchone()
    if not row:
        raise ToolError("Ese aviso no existe o ya no está activo.")
    return {**_public(row), "how_to_claim": HOW_TO_CLAIM}


@server.tool(
    title="Preparar un aviso",
    annotations=ToolAnnotations(
        read_only_hint=False, destructive_hint=False, idempotent_hint=False, open_world_hint=True
    ),
)
def create_post_draft(
    ctx: Context,
    kind: Annotated[
        Literal["lost", "found"], Field(description="'lost' si lo perdió, 'found' si lo encontró")
    ],
    category: Annotated[
        Category, Field(description="documents, wallets, keys, electronics, pets u other")
    ],
    title: Annotated[
        str,
        Field(
            min_length=4,
            max_length=90,
            description="Genérico y sin rasgos únicos. Ej.: 'Billetera de cuero marrón'.",
        ),
    ],
    description: Annotated[
        str,
        Field(
            min_length=10,
            max_length=1200,
            description="Qué es, cuándo y dónde, sin datos personales y sin los detalles que "
            "sirven para probar que es de alguien.",
        ),
    ],
    occurred_on: Annotated[date, Field(description="Fecha de la pérdida o el hallazgo")],
    place: Annotated[
        str,
        Field(
            min_length=3,
            max_length=160,
            description="Lugar público en texto: barrio, estación, línea de colectivo y ciudad, "
            "edificio. Nunca un domicilio particular.",
        ),
    ],
    country: Annotated[str, Field(min_length=2, max_length=2)] = "ar",
) -> dict[str, Any]:
    """Prepara un aviso de algo perdido o encontrado y devuelve un enlace para publicarlo.

    No publica nada: la persona abre publish_url, ingresa (o crea su cuenta), revisa el texto,
    ajusta el punto en el mapa y confirma. Después el aviso pasa por moderación. El enlace
    vence a las 24 horas. Compartí publish_url tal cual con la persona.
    """
    _throttle(ctx, "draft", 60, 3600)
    try:
        title, description, place = (public_text(v) for v in (title, description, place))
    except ValueError as error:
        raise ToolError(f"{error}. Reescribí el texto sin esos datos.") from None
    if occurred_on > datetime.now(timezone.utc).date():
        raise ToolError("La fecha no puede ser futura.")
    try:
        spot: dict[str, Any] | None = geocode(place, country)
    except PlaceNotFound:
        spot = None
    token = secrets.token_urlsafe(24)
    with transaction() as conn:
        conn.execute(
            """INSERT INTO post_drafts(token_hash,kind,category,title,description,occurred_on,
              place,latitude,longitude) VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s)""",
            (
                digest(token),
                kind,
                category,
                title,
                description,
                occurred_on,
                place,
                spot and spot["latitude"],
                spot and spot["longitude"],
            ),
        )
    steps = [
        "Abrí publish_url y entrá con tu cuenta de Lost Things (o creala; es gratis).",
        "Revisá el texto y ajustá el punto en el mapa: el punto exacto queda privado.",
        "Guardá para vos un detalle que no esté en el aviso: sirve para verificar a quien "
        "responda.",
        "Enviá el aviso: se publica después de la moderación.",
    ]
    result: dict[str, Any] = {
        "publish_url": f"{_site()}/?draft={token}",
        "expires_in_hours": 24,
        "draft": {
            "kind": kind,
            "category": category,
            "title": title,
            "description": description,
            "occurred_on": occurred_on.isoformat(),
            "place": place,
            "located": spot is not None,
        },
        "next_steps": steps,
    }
    if spot is None:
        result["note"] = "No pude ubicar el lugar: la persona va a marcarlo en el mapa."
    else:
        result["attribution"] = ATTRIBUTION
    if category == "documents" and kind == "found":
        result["legal_note"] = (
            "En Argentina, un DNI encontrado debe entregarse en una comisaría, un juzgado de paz "
            "o el Registro Civil. El aviso sirve para contar dónde quedó; no publiques fotos ni "
            "números del documento."
        )
    return result


# Transporte HTTP sin estado: cada pedido es independiente y responde JSON.
# El servidor es público y sin cookies, así que la protección contra DNS rebinding
# (pensada para servidores locales) no aplica.
http_app = server.streamable_http_app(
    streamable_http_path="/mcp",
    json_response=True,
    stateless_http=True,
    max_request_body_size=32_768,
    transport_security=TransportSecuritySettings(enable_dns_rebinding_protection=False),
)
