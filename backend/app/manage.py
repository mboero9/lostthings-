"""Explicit operator commands. No demo accounts, coupons or elevated roles created on startup."""

import argparse
import getpass
from pathlib import Path

from .db import transaction
from .security import passwords


def main():
    parser = argparse.ArgumentParser()
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("migrate")
    commands.add_parser("cleanup")
    admin = commands.add_parser("create-admin")
    admin.add_argument("email")
    member = commands.add_parser("partner-member")
    member.add_argument("email")
    member.add_argument("partner_id")
    args = parser.parse_args()
    with transaction() as conn:
        if args.command == "migrate":
            # Advisory lock prevents simultaneous migrations by multiple containers.
            conn.execute("SELECT pg_advisory_xact_lock(84129011)")
            exists = conn.execute(
                "SELECT to_regclass('public.schema_migrations') AS name"
            ).fetchone()["name"]
            if exists:
                print("Esquema ya instalado")
                return
            script = (Path(__file__).parent.parent / "migrations/001_initial.sql").read_text()
            conn.execute(script, prepare=False)
            print("Migración 001 aplicada")
        elif args.command == "create-admin":
            password = getpass.getpass("Contraseña de administrador (mínimo 16 caracteres): ")
            if len(password) < 16:
                parser.error("La contraseña debe tener al menos 16 caracteres")
            conn.execute(
                """INSERT INTO users(email,display_name,password_hash,email_verified_at,role,adult_confirmed)
              VALUES(%s,'Moderación',%s,now(),'admin',true)
              ON CONFLICT(email) DO UPDATE SET role='admin',email_verified_at=now(),password_hash=EXCLUDED.password_hash""",
                (args.email.lower(), passwords.hash(password)),
            )
            print("Cuenta administradora preparada")
        elif args.command == "partner-member":
            user = conn.execute(
                "SELECT id FROM users WHERE email=%s AND email_verified_at IS NOT NULL",
                (args.email.lower(),),
            ).fetchone()
            if not user:
                parser.error("La cuenta debe existir y tener correo verificado")
            conn.execute("UPDATE users SET role='partner' WHERE id=%s", (user["id"],))
            conn.execute(
                "INSERT INTO partner_members(user_id,partner_id) VALUES(%s,%s) ON CONFLICT DO NOTHING",
                (user["id"], args.partner_id),
            )
            print("Membresía asignada")
        elif args.command == "cleanup":
            conn.execute("DELETE FROM auth_sessions WHERE expires_at<now()")
            conn.execute("DELETE FROM email_tokens WHERE expires_at<now()")
            conn.execute("DELETE FROM rate_buckets WHERE expires_at<now()")
            conn.execute("""UPDATE posts SET status='expired',exact_location_cipher=NULL
              WHERE expires_at<now() AND status IN ('pending','active','hidden','matched')""")
            conn.execute("""UPDATE posts SET exact_location_cipher=NULL WHERE id IN
              (SELECT post_id FROM returns WHERE completed_at<now()-interval '30 days')""")
            conn.execute("""DELETE FROM messages WHERE claim_id IN
              (SELECT claim_id FROM returns WHERE completed_at<now()-interval '30 days')""")
            conn.execute("""UPDATE claims SET proof_cipher='' WHERE post_id IN
              (SELECT post_id FROM returns WHERE completed_at<now()-interval '30 days')""")
            conn.execute(
                "DELETE FROM posts WHERE expires_at<now()-interval '30 days' AND status='expired'"
            )
            conn.execute("""DELETE FROM posts WHERE id IN
              (SELECT post_id FROM returns WHERE completed_at<now()-interval '90 days')""")
            conn.execute(
                "DELETE FROM reports WHERE status='resolved' AND created_at<now()-interval '90 days'"
            )
            conn.execute("DELETE FROM audit_log WHERE created_at<now()-interval '180 days'")
            print("Retención aplicada")


if __name__ == "__main__":
    main()
