"""
Dual-backend persistent datastore for ihavegotlove:
- Uses PostgreSQL (psycopg3) when DATABASE_URL is configured (Render / Railway / Supabase / Neon).
- Includes automatic transient DNS retry + Render cross-region external hostname fallback
  so short internal Render hostnames (dpg-...) never fail with Name or service not known!
- Falls back to local SQLite3 when DATABASE_URL is not set (local development).
"""

import os
import sqlite3
import time
from pathlib import Path
from typing import Any, Iterable, Optional
from urllib.parse import urlparse, urlunparse

DATABASE_URL = (os.environ.get("DATABASE_URL") or "").strip()
USE_POSTGRES = DATABASE_URL.startswith(("postgres://", "postgresql://"))

if USE_POSTGRES:
    import psycopg
    from psycopg.rows import dict_row

_RENDER_REGIONS = ("oregon", "virginia", "ohio", "frankfurt", "singapore")
_RESOLVED_PG_DSN: Optional[str] = None


class DBConnection:
    """Unified thin wrapper exposing execute / fetchone / fetchall / commit / close."""

    def __init__(self, conn: Any, is_pg: bool):
        self._conn = conn
        self.is_pg = is_pg

    def _adapt_sql(self, sql: str) -> str:
        if not self.is_pg:
            return sql
        return sql.replace("?", "%s")

    def execute(self, sql: str, params: Iterable[Any] = ()) -> Any:
        adapted = self._adapt_sql(sql)
        return self._conn.execute(adapted, tuple(params))

    def insert_returning_id(self, sql: str, params: Iterable[Any] = ()) -> int:
        if self.is_pg:
            cur = self._conn.execute(self._adapt_sql(sql) + " RETURNING id", tuple(params))
            row = cur.fetchone()
            return int(row["id"])
        cur = self._conn.execute(sql, tuple(params))
        return int(cur.lastrowid)

    def commit(self) -> None:
        self._conn.commit()

    def close(self) -> None:
        self._conn.close()


def _normalize_dsn(raw_dsn: str) -> str:
    if raw_dsn.startswith("postgres://"):
        return "postgresql://" + raw_dsn[len("postgres://"):]
    return raw_dsn


def _render_external_candidates(dsn: str) -> list[str]:
    """If DSN uses a short Render internal hostname (dpg-... without dots), generate external TLS candidates."""
    parsed = urlparse(dsn)
    host = parsed.hostname or ""
    if not host.startswith("dpg-") or "." in host:
        return []

    candidates = []
    for region in _RENDER_REGIONS:
        ext_host = f"{host}.{region}-postgres.render.com"
        # Rebuild netloc preserving userinfo and port
        userinfo = ""
        if parsed.username:
            userinfo = parsed.username
            if parsed.password is not None:
                userinfo += f":{parsed.password}"
            userinfo += "@"
        port = f":{parsed.port}" if parsed.port else ""
        netloc = f"{userinfo}{ext_host}{port}"
        query = parsed.query
        if "sslmode=" not in query:
            query = f"{query}&sslmode=require" if query else "sslmode=require"
        candidates.append(urlunparse(parsed._replace(netloc=netloc, query=query)))
    return candidates


def _connect_postgres() -> Any:
    global _RESOLVED_PG_DSN
    base_dsn = _normalize_dsn(DATABASE_URL)

    # 1. Try cached working DSN first (with brief retry for transient hiccups)
    primary = _RESOLVED_PG_DSN or base_dsn
    last_err: Optional[Exception] = None
    for attempt in range(3):
        try:
            return psycopg.connect(primary, row_factory=dict_row, connect_timeout=6)
        except Exception as exc:
            last_err = exc
            if attempt < 2:
                time.sleep(0.35 * (attempt + 1))

    # 2. If cached DSN failed, reset cache and try base_dsn once
    if _RESOLVED_PG_DSN and _RESOLVED_PG_DSN != base_dsn:
        _RESOLVED_PG_DSN = None
        try:
            conn = psycopg.connect(base_dsn, row_factory=dict_row, connect_timeout=6)
            _RESOLVED_PG_DSN = base_dsn
            return conn
        except Exception as exc:
            last_err = exc

    # 3. If short Render internal hostname failed DNS resolution, probe external regional TLS hostnames
    err_str = str(last_err or "").lower()
    if "resolve" in err_str or "name or service" in err_str or "nodename" in err_str or "timeout" in err_str:
        for cand in _render_external_candidates(base_dsn):
            try:
                conn = psycopg.connect(cand, row_factory=dict_row, connect_timeout=5)
                _RESOLVED_PG_DSN = cand
                print("[db] Connected via Render external Postgres fallback.")
                return conn
            except Exception as exc:
                last_err = exc

    if last_err:
        raise last_err
    raise RuntimeError("No se pudo conectar a PostgreSQL.")


def open_db(sqlite_path: Path) -> DBConnection:
    if USE_POSTGRES:
        conn = _connect_postgres()
        return DBConnection(conn, is_pg=True)

    conn = sqlite3.connect(sqlite_path)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return DBConnection(conn, is_pg=False)


def is_unique_violation(exc: Exception) -> bool:
    if isinstance(exc, sqlite3.IntegrityError):
        return True
    if USE_POSTGRES and isinstance(exc, psycopg.errors.UniqueViolation):
        return True
    return False


def init_schema(sqlite_path: Path) -> None:
    db = open_db(sqlite_path)
    try:
        if db.is_pg:
            stmts = [
                """
                CREATE TABLE IF NOT EXISTS users (
                    id SERIAL PRIMARY KEY,
                    username TEXT NOT NULL UNIQUE,
                    display_name TEXT NOT NULL,
                    password_hash TEXT NOT NULL,
                    salt TEXT NOT NULL,
                    created_at BIGINT NOT NULL
                )
                """,
                "CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username_lower ON users (LOWER(username))",
                """
                CREATE TABLE IF NOT EXISTS sessions (
                    token TEXT PRIMARY KEY,
                    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                    expires_at BIGINT NOT NULL
                )
                """,
                """
                CREATE TABLE IF NOT EXISTS calendars (
                    id SERIAL PRIMARY KEY,
                    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                    slug TEXT NOT NULL UNIQUE,
                    title TEXT NOT NULL,
                    settings_json TEXT NOT NULL,
                    created_at BIGINT NOT NULL,
                    updated_at BIGINT NOT NULL
                )
                """,
                """
                CREATE TABLE IF NOT EXISTS days (
                    id SERIAL PRIMARY KEY,
                    calendar_id INTEGER NOT NULL REFERENCES calendars(id) ON DELETE CASCADE,
                    day_number INTEGER NOT NULL,
                    door_json TEXT NOT NULL,
                    canvas_json TEXT NOT NULL,
                    opened_at BIGINT,
                    reaction_json TEXT,
                    redeemed_coupons_json TEXT NOT NULL DEFAULT '[]',
                    interactions_json TEXT NOT NULL DEFAULT '{}',
                    updated_at BIGINT NOT NULL,
                    UNIQUE (calendar_id, day_number)
                )
                """,
                """
                CREATE TABLE IF NOT EXISTS media_files (
                    id SERIAL PRIMARY KEY,
                    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                    calendar_id INTEGER REFERENCES calendars(id) ON DELETE SET NULL,
                    filename TEXT NOT NULL UNIQUE,
                    original_name TEXT NOT NULL,
                    mime_type TEXT NOT NULL,
                    media_kind TEXT NOT NULL,
                    size_bytes BIGINT NOT NULL,
                    data_blob BYTEA,
                    created_at BIGINT NOT NULL
                )
                """,
                """
                CREATE TABLE IF NOT EXISTS media_chunks (
                    media_id INTEGER NOT NULL REFERENCES media_files(id) ON DELETE CASCADE,
                    chunk_index INTEGER NOT NULL,
                    chunk_blob BYTEA NOT NULL,
                    PRIMARY KEY (media_id, chunk_index)
                )
                """,
            ]
            for st in stmts:
                db.execute(st)
            # Non-destructive additive migrations for existing PostgreSQL databases
            db.execute("ALTER TABLE days ADD COLUMN IF NOT EXISTS interactions_json TEXT NOT NULL DEFAULT '{}'")
            db.execute("ALTER TABLE media_files ADD COLUMN IF NOT EXISTS data_blob BYTEA")
            db.commit()
        else:
            db._conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS users (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
                    display_name TEXT NOT NULL,
                    password_hash TEXT NOT NULL,
                    salt TEXT NOT NULL,
                    created_at INTEGER NOT NULL
                );

                CREATE TABLE IF NOT EXISTS sessions (
                    token TEXT PRIMARY KEY,
                    user_id INTEGER NOT NULL,
                    expires_at INTEGER NOT NULL,
                    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS calendars (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    user_id INTEGER NOT NULL,
                    slug TEXT NOT NULL UNIQUE,
                    title TEXT NOT NULL,
                    settings_json TEXT NOT NULL,
                    created_at INTEGER NOT NULL,
                    updated_at INTEGER NOT NULL,
                    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS days (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    calendar_id INTEGER NOT NULL,
                    day_number INTEGER NOT NULL,
                    door_json TEXT NOT NULL,
                    canvas_json TEXT NOT NULL,
                    opened_at INTEGER,
                    reaction_json TEXT,
                    redeemed_coupons_json TEXT NOT NULL DEFAULT '[]',
                    interactions_json TEXT NOT NULL DEFAULT '{}',
                    updated_at INTEGER NOT NULL,
                    UNIQUE (calendar_id, day_number),
                    FOREIGN KEY (calendar_id) REFERENCES calendars(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS media_files (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    user_id INTEGER NOT NULL,
                    calendar_id INTEGER,
                    filename TEXT NOT NULL UNIQUE,
                    original_name TEXT NOT NULL,
                    mime_type TEXT NOT NULL,
                    media_kind TEXT NOT NULL,
                    size_bytes INTEGER NOT NULL,
                    data_blob BLOB,
                    created_at INTEGER NOT NULL,
                    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
                    FOREIGN KEY (calendar_id) REFERENCES calendars(id) ON DELETE SET NULL
                );

                CREATE TABLE IF NOT EXISTS media_chunks (
                    media_id INTEGER NOT NULL,
                    chunk_index INTEGER NOT NULL,
                    chunk_blob BLOB NOT NULL,
                    PRIMARY KEY (media_id, chunk_index),
                    FOREIGN KEY (media_id) REFERENCES media_files(id) ON DELETE CASCADE
                );
                """
            )
            # Non-destructive additive migrations for existing SQLite databases (zero data loss!)
            day_cols = {r["name"] for r in db.execute("PRAGMA table_info(days)").fetchall()}
            if "interactions_json" not in day_cols:
                db.execute("ALTER TABLE days ADD COLUMN interactions_json TEXT NOT NULL DEFAULT '{}'")
            media_cols = {r["name"] for r in db.execute("PRAGMA table_info(media_files)").fetchall()}
            if "data_blob" not in media_cols:
                db.execute("ALTER TABLE media_files ADD COLUMN data_blob BLOB")
            db.commit()
    finally:
        db.close()
