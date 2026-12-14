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
    body = f"""<div style="background:#fff8f0;padding:32px 16px;font-family:Inter,Arial,sans-serif">
<div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #efe1d2;border-radius:20px;padding:32px;color:#4a3b31;box-shadow:0 8px 18px rgba(122,75,42,.08)">
<p style="margin:0 0 24px;font-size:22px;font-weight:800;color:#2b1d14">lost <span style="color:#0b7a6e">things</span></p>
<p style="margin:0 0 24px;font-size:16px;line-height:1.6">{html.escape(intro)}</p>
<a href="{html.escape(link)}" style="display:inline-block;background:#0b7a6e;color:#ffffff;text-decoration:none;font-weight:600;padding:14px 22px;border-radius:12px">{action}</a>
<p style="margin:28px 0 8px;font-size:13px;color:#6e5f55">O copiá este código de un solo uso:</p>
<p style="margin:0 0 24px;font-family:Menlo,monospace;font-size:13px;word-break:break-all;color:#2b1d14">{html.escape(token)}</p>
<p style="margin:0;font-size:13px;line-height:1.6;color:#8f7f74">Vence en 30 minutos. Si no lo solicitaste, ignorá este correo y no compartas el código.</p>
</div>
<p style="text-align:center;margin:20px 0 0;font-size:12px;color:#8f7f74">Lost Things · Cosas perdidas y encontradas · lostthings.us</p>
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
