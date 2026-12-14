import html
import logging
import secrets
import smtplib
from email.message import EmailMessage

import httpx

from .config import settings
from .security import digest

log = logging.getLogger("lostthings.mail")


def send_code(conn, user_id, address, purpose):
    token = secrets.token_urlsafe(32)
    # Only one outstanding token per user/purpose. No token is written to application logs.
    conn.execute("DELETE FROM email_tokens WHERE user_id=%s AND purpose=%s", (user_id, purpose))
    conn.execute(
        """INSERT INTO email_tokens(token_hash,user_id,purpose,expires_at)
      VALUES(%s,%s,%s,now()+interval '30 minutes')""",
        (digest(token), user_id, purpose),
    )
    config = settings()
    verify = purpose == "verify"
    param = "verify" if verify else "reset"
    link = f"{config.public_site_url.rstrip('/')}/?{param}={token}"
    subject = "Lost Things · " + ("Verificá tu correo" if verify else "Restablecé tu contraseña")
    action = "Verificar mi correo" if verify else "Elegir una contraseña nueva"
    intro = (
        "Confirmá tu correo para publicar avisos y responder a otras personas."
        if verify
        else "Pediste restablecer tu contraseña de Lost Things."
    )
    text = (
        f"{intro}\n\n{action}: {link}\n\n"
        f"Si preferís, tu código de un solo uso es:\n\n{token}\n\n"
        "Vence en 30 minutos. Si no lo solicitaste, ignorá este correo y no compartas el código.\n\n"
        "Lost Things · Cosas perdidas y encontradas · https://lostthings.us"
    )
    body = f"""<div style="background:#05070d;padding:32px 16px;font-family:Inter,Arial,sans-serif">
<div style="max-width:520px;margin:0 auto;background:#0a0f1e;border:1px solid #232a40;border-radius:20px;padding:32px;color:#c9d1ea">
<p style="margin:0 0 24px;font-size:20px;font-weight:700;color:#eef2ff">lost <span style="color:#98a2c0">things</span></p>
<p style="margin:0 0 24px;font-size:16px;line-height:1.6">{html.escape(intro)}</p>
<a href="{html.escape(link)}" style="display:inline-block;background:#5bf5c8;color:#03140e;text-decoration:none;font-weight:600;padding:14px 22px;border-radius:12px">{action}</a>
<p style="margin:28px 0 8px;font-size:13px;color:#98a2c0">O copiá este código de un solo uso:</p>
<p style="margin:0 0 24px;font-family:Menlo,monospace;font-size:13px;word-break:break-all;color:#eef2ff">{html.escape(token)}</p>
<p style="margin:0;font-size:13px;line-height:1.6;color:#646e8f">Vence en 30 minutos. Si no lo solicitaste, ignorá este correo y no compartas el código.</p>
</div>
<p style="text-align:center;margin:20px 0 0;font-size:12px;color:#646e8f">Lost Things · Cosas perdidas y encontradas · lostthings.us</p>
</div>"""
    message = EmailMessage()
    message["Subject"] = subject
    message["From"] = config.mail_from
    message["To"] = address
    message.set_content(text)
    if config.resend_api_key:
        # API HTTPS de Resend: Railway no permite SMTP saliente en los planes Free, Trial y Hobby.
        try:
            response = httpx.post(
                config.resend_api_url,
                headers={"Authorization": f"Bearer {config.resend_api_key}"},
                json={
                    "from": config.mail_from,
                    "to": [address],
                    "subject": subject,
                    "text": text,
                    "html": body,
                },
                timeout=10,
            )
            response.raise_for_status()
        except httpx.HTTPStatusError as error:
            # El cuerpo de error de Resend explica la causa (por ejemplo, dominio sin verificar).
            log.error(
                "Resend rechazó el correo: %s %s",
                error.response.status_code,
                error.response.text[:300],
            )
            raise ConnectionError("No se pudo enviar el correo") from error
        except httpx.HTTPError as error:
            log.error("No se pudo conectar con Resend: %s", type(error).__name__)
            raise ConnectionError("No se pudo enviar el correo") from error
        return
    with smtplib.SMTP(config.smtp_host, config.smtp_port, timeout=10) as smtp:
        if config.smtp_starttls:
            smtp.starttls()
        if config.smtp_user:
            smtp.login(config.smtp_user, config.smtp_password)
        smtp.send_message(message)
