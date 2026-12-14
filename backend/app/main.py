import smtplib
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from . import auth, claims, drafts, moderation, posts, rewards
from .config import settings
from .db import pool
from .mcp_server import http_app as mcp_http_app
from .mcp_server import server as mcp_server


@asynccontextmanager
async def lifespan(app):
    pool().wait(timeout=15)
    async with mcp_server.session_manager.run():
        yield
    pool().close()


app = FastAPI(title="Lost Things API", version="0.1.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings().origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "DELETE"],
    allow_headers=["Authorization", "Content-Type"],
)


@app.middleware("http")
async def headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["Cache-Control"] = "no-store"
    return response


@app.exception_handler(smtplib.SMTPException)
@app.exception_handler(ConnectionError)
@app.exception_handler(TimeoutError)
def mail_unavailable(request: Request, exc: Exception):
    return JSONResponse(
        status_code=503,
        content={"detail": "No se pudo completar la operación. Reintentá más tarde."},
    )


FIELD_NAMES = {
    "email": "Correo",
    "password": "Contraseña",
    "display_name": "Alias",
    "terms_accepted": "Normas",
    "adult_confirmed": "Mayoría de edad",
    "title": "Título",
    "description": "Descripción",
    "occurred_on": "Fecha",
    "proof": "Detalle privado",
    "body": "Mensaje",
    "token": "Código",
    "latitude": "Latitud",
    "longitude": "Longitud",
}


def spanish_error(error: dict) -> str:
    """Traduce un error de validación de Pydantic a un mensaje claro en español."""
    field = next((str(x) for x in reversed(error.get("loc", ())) if isinstance(x, str)), "")
    name = FIELD_NAMES.get(field, "Dato")
    kind = error.get("type", "")
    ctx = error.get("ctx") or {}
    if field == "terms_accepted":
        return "Tenés que aceptar las normas para crear la cuenta."
    if field == "adult_confirmed":
        return "Tenés que confirmar que sos mayor de 18 años."
    if kind == "missing":
        return f"{name}: falta completarlo."
    if kind == "string_too_short":
        return f"{name}: tiene que tener al menos {ctx.get('min_length')} caracteres."
    if kind == "string_too_long":
        return f"{name}: puede tener hasta {ctx.get('max_length')} caracteres."
    if kind == "value_error":
        message = str(error.get("msg", ""))
        if field == "email":
            return "Correo: revisá que esté bien escrito."
        if field == "display_name":
            return (
                "Alias: no puede tener 6 o más números seguidos, un correo ni un enlace, "
                "porque lo ven otras personas. Probá con letras o con menos números."
            )
        return message.removeprefix("Value error, ")
    if kind.startswith("date"):
        return f"{name}: usá el formato AAAA-MM-DD."
    return f"{name}: revisá el valor ingresado."


@app.exception_handler(RequestValidationError)
def validation_error(request: Request, exc: RequestValidationError):
    messages = list(dict.fromkeys(spanish_error(e) for e in exc.errors()))
    return JSONResponse(status_code=422, content={"detail": [{"msg": m} for m in messages]})


@app.get("/health")
def health():
    with pool().connection() as conn:
        conn.execute("SELECT 1").fetchone()
    return {"status": "ok"}


for router in (
    auth.router,
    posts.router,
    drafts.router,
    claims.router,
    rewards.router,
    moderation.router,
):
    app.include_router(router)


# Servidor MCP público en /mcp (ver app/mcp_server.py). Es sin estado: sólo POST.
# GET abriría un canal de eventos que nunca se cierra y DELETE no tiene sesión que borrar.
@app.api_route("/mcp", methods=["GET", "DELETE"], include_in_schema=False)
def mcp_post_only():
    return JSONResponse(
        status_code=405,
        content={"detail": "El servidor MCP de Lost Things acepta sólo POST."},
        headers={"Allow": "POST"},
    )


app.router.routes.extend(mcp_http_app.routes)
