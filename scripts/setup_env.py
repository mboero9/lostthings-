"""Generate LOCAL development secrets, never overwrite an existing .env and never print secrets."""
import base64
import os
import secrets
from pathlib import Path

root = Path(__file__).resolve().parents[1]
target = root / ".env"
if target.exists():
    raise SystemExit(".env ya existe. No se modificó.")
data = (f"POSTGRES_PASSWORD={secrets.token_hex(24)}\nJWT_SECRET={secrets.token_hex(32)}\n"
        f"ENCRYPTION_KEY={base64.urlsafe_b64encode(os.urandom(32)).decode()}\n"
        "ENVIRONMENT=development\nCORS_ORIGINS=http://localhost:8081,http://localhost:19006\n"
        "SMTP_HOST=mailpit\nSMTP_PORT=1025\nSMTP_STARTTLS=false\n"
        "MAIL_FROM=Lost Things <no-reply@lost.local>\n")
with target.open("x") as file:
    file.write(data)
target.chmod(0o600)
client_env = root / "client/.env"
if not client_env.exists():
    with client_env.open("x") as file:
        file.write((root / "client/.env.example").read_text())
    client_env.chmod(0o600)
print("Configuración local creada. Agregá las claves de Maps en client/.env.")
