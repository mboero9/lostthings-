import secrets
import smtplib
from email.message import EmailMessage

import httpx

from .config import settings
from .security import digest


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
    message = EmailMessage()
    message["Subject"] = "Lost Things · " + (
        "Verificá tu correo" if purpose == "verify" else "Restablecé tu contraseña"
    )
    message["From"] = config.mail_from
    message["To"] = address
    message.set_content(
        f"Tu código de un solo uso es:\n\n{token}\n\n"
        "Pegalo en la pantalla de Lost Things. Vence en 30 minutos.\n"
        "Si no lo solicitaste, ignorá este correo. No compartas el código."
    )
    if config.resend_api_key:
        # API HTTPS de Resend: Railway no permite SMTP saliente en los planes Free, Trial y Hobby.
        try:
            response = httpx.post(
                config.resend_api_url,
                headers={"Authorization": f"Bearer {config.resend_api_key}"},
                json={
                    "from": config.mail_from,
                    "to": [address],
                    "subject": message["Subject"],
                    "text": message.get_content(),
                },
                timeout=10,
            )
            response.raise_for_status()
        except httpx.HTTPError as error:
            raise ConnectionError("No se pudo enviar el correo") from error
        return
    with smtplib.SMTP(config.smtp_host, config.smtp_port, timeout=10) as smtp:
        if config.smtp_starttls:
            smtp.starttls()
        if config.smtp_user:
            smtp.login(config.smtp_user, config.smtp_password)
        smtp.send_message(message)
