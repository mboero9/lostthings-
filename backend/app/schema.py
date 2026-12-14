"""Migraciones SQL numeradas (migrations/NNN_nombre.sql), aplicadas una sola vez y en orden."""

from pathlib import Path

MIGRATIONS = Path(__file__).parent.parent / "migrations"


def _first(row):
    return row[0] if isinstance(row, (tuple, list)) else next(iter(row.values()))


def migrate(conn) -> list[int]:
    """Aplica las migraciones pendientes y devuelve sus números. No borra datos."""
    applied: set[int] = set()
    if _first(conn.execute("SELECT to_regclass('public.schema_migrations')").fetchone()):
        applied = {_first(r) for r in conn.execute("SELECT version FROM schema_migrations")}
    done = []
    for path in sorted(MIGRATIONS.glob("[0-9][0-9][0-9]_*.sql")):
        version = int(path.name[:3])
        if version in applied:
            continue
        # Cada archivo registra su propia versión en schema_migrations.
        conn.execute(path.read_text(), prepare=False)
        done.append(version)
    return done
