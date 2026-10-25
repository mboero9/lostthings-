import smtplib
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from . import auth, claims, moderation, posts, rewards
from .config import settings
from .db import pool


@asynccontextmanager
async def lifespan(app):
    pool().wait(timeout=15)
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


@app.get("/health")
def health():
    with pool().connection() as conn:
        conn.execute("SELECT 1").fetchone()
    return {"status": "ok"}


for router in (auth.router, posts.router, claims.router, rewards.router, moderation.router):
    app.include_router(router)
