"""Postgres connection pool and a tiny forward-only migration runner (migrations/NNN_name.sql)."""
from __future__ import annotations

import logging
from pathlib import Path

from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

log = logging.getLogger("dd.db")
MIGRATIONS = Path(__file__).resolve().parent.parent / "migrations"


def make_pool(url: str, max_size: int = 10) -> ConnectionPool:
    pool = ConnectionPool(url, min_size=1, max_size=max_size, kwargs={"row_factory": dict_row, "autocommit": False},
                          open=False)
    pool.open(wait=True, timeout=15)
    return pool


def migrate(pool: ConnectionPool) -> list[str]:
    """Apply every migration file not yet recorded in schema_migrations, each in its own transaction."""
    applied: list[str] = []
    with pool.connection() as conn:
        conn.execute("CREATE TABLE IF NOT EXISTS schema_migrations "
                     "(name text PRIMARY KEY, at timestamptz DEFAULT now())")
        conn.commit()
        done = {r["name"] for r in conn.execute("SELECT name FROM schema_migrations")}
        for f in sorted(MIGRATIONS.glob("*.sql")):
            if f.name in done:
                continue
            with conn.transaction():
                conn.execute(f.read_text("utf-8"))
                conn.execute("INSERT INTO schema_migrations (name) VALUES (%s)", (f.name,))
            applied.append(f.name)
            log.info("applied migration %s", f.name)
    return applied
