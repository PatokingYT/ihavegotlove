"""
Lumina Adviento — Full-Stack Customizable Romantic Advent Calendar Server
Backend built with aiohttp + SQLite3 + secure PBKDF2 authentication + Range-enabled media streaming.
"""

import asyncio
import gc
import hashlib
import hmac
import json
import mimetypes
import os
import re
import secrets
import time
from datetime import datetime, timezone, timedelta
from pathlib import Path
from typing import Any, Dict, Optional
from urllib.parse import quote, urlparse

import aiohttp
from aiohttp import web

from crypto_utils import (
    decrypt_bytes,
    decrypt_str,
    encrypt_bytes,
    encrypt_str,
    init_crypto,
    sign_calendar_unlock_token,
    verify_calendar_unlock_token,
)
from db import DBConnection, USE_POSTGRES, init_schema, is_unique_violation, open_db

BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = BASE_DIR / "static"
DATA_DIR = Path(os.environ.get("DATA_DIR", str(BASE_DIR / "data"))).resolve()
UPLOADS_DIR = DATA_DIR / "uploads"
DB_PATH = DATA_DIR / "advent.db"

DATA_DIR.mkdir(parents=True, exist_ok=True)
UPLOADS_DIR.mkdir(parents=True, exist_ok=True)

SESSION_COOKIE = "lumina_session"
UNLOCK_COOKIE = "ihgl_unlock"
SESSION_TTL = 60 * 60 * 24 * 30  # 30 days
MAX_UPLOAD_BYTES = 60 * 1024 * 1024  # 60 MB

# In-memory brute-force rate limiter (per IP + scope)
_RATE_BUCKETS: Dict[str, list[float]] = {}
RATE_WINDOW_SEC = 300
RATE_MAX_FAILS = 15

# Lightweight in-memory media owner cache (reduces PostgreSQL connections on image/GIF loads)
_MEDIA_OWNER_CACHE: Dict[str, int] = {}
MAX_DB_BLOB_BYTES = 25 * 1024 * 1024  # 25 MB persisted safely via 512 KB streaming chunks
MEDIA_CHUNK_SIZE = 512 * 1024  # 512 KB per encrypted chunk (<2 MB peak RAM!)


def get_client_ip(request: web.Request) -> str:
    fwd = request.headers.get("X-Forwarded-For", "")
    if fwd:
        return fwd.split(",")[0].strip()
    return request.remote or "local"


def is_rate_limited(request: web.Request, scope: str) -> bool:
    key = f"{scope}:{get_client_ip(request)}"
    now = time.time()
    hits = [t for t in _RATE_BUCKETS.get(key, []) if now - t < RATE_WINDOW_SEC]
    _RATE_BUCKETS[key] = hits
    return len(hits) >= RATE_MAX_FAILS


def record_auth_failure(request: web.Request, scope: str) -> None:
    key = f"{scope}:{get_client_ip(request)}"
    now = time.time()
    hits = [t for t in _RATE_BUCKETS.get(key, []) if now - t < RATE_WINDOW_SEC]
    hits.append(now)
    _RATE_BUCKETS[key] = hits


def is_https_request(request: web.Request) -> bool:
    return request.scheme == "https" or request.headers.get("X-Forwarded-Proto", "").lower() == "https"


def dump_json_enc(obj: Any) -> str:
    return encrypt_str(json.dumps(obj, ensure_ascii=False)) or ""


def load_json_enc(raw: Optional[str], default: Any = None) -> Any:
    if not raw:
        return default
    try:
        plain = decrypt_str(raw)
        return json.loads(plain)
    except Exception:
        return default

ALLOWED_MIME_PREFIXES = ("image/", "audio/", "video/")
ALLOWED_EXTENSIONS = {
    ".jpg", ".jpeg", ".png", ".gif", ".webp", ".svg", ".avif",
    ".mp3", ".wav", ".ogg", ".m4a", ".aac", ".flac", ".webm", ".opus",
    ".mp4", ".mov", ".m4v",
}

mimetypes.add_type("audio/mp4", ".m4a")
mimetypes.add_type("audio/webm", ".webm")
mimetypes.add_type("audio/ogg", ".ogg")
mimetypes.add_type("image/webp", ".webp")


# ---------------------------------------------------------------------------
# Database Helpers (Dual PostgreSQL / SQLite via db.py)
# ---------------------------------------------------------------------------

def get_db() -> DBConnection:
    return open_db(DB_PATH)


def init_db() -> None:
    init_schema(DB_PATH)


# ---------------------------------------------------------------------------
# Auth & Security Helpers
# ---------------------------------------------------------------------------

def hash_password(password: str, salt: Optional[str] = None) -> tuple[str, str]:
    if salt is None:
        salt = secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode("utf-8"),
        salt.encode("utf-8"),
        200_000,
    )
    return dk.hex(), salt


def verify_password(password: str, stored_hash: str, salt: str) -> bool:
    computed, _ = hash_password(password, salt)
    return hmac.compare_digest(computed, stored_hash)


def slugify(text: str) -> str:
    clean = re.sub(r"[^a-zA-Z0-9]+", "-", text.lower()).strip("-")
    clean = clean[:32] or "mi-calendario"
    suffix = secrets.token_hex(3)
    return f"{clean}-{suffix}"


def get_current_user(request: web.Request) -> Optional[Dict[str, Any]]:
    token = request.cookies.get(SESSION_COOKIE)
    if not token:
        return None
    now = int(time.time())
    conn = get_db()
    try:
        row = conn.execute(
            """
            SELECT u.id, u.username, u.display_name, u.created_at
            FROM sessions s
            JOIN users u ON u.id = s.user_id
            WHERE s.token = ? AND s.expires_at > ?
            """,
            (token, now),
        ).fetchone()
        return dict(row) if row else None
    finally:
        conn.close()


def require_user(request: web.Request) -> Dict[str, Any]:
    user = get_current_user(request)
    if not user:
        raise web.HTTPUnauthorized(
            text=json.dumps({"error": "Debes iniciar sesión para continuar."}),
            content_type="application/json",
        )
    return user


# ---------------------------------------------------------------------------
# Default Calendar Factory
# ---------------------------------------------------------------------------

def default_calendar_settings(title: str, recipient: str, sender: str) -> Dict[str, Any]:
    return {
        "title": title,
        "subtitle": f"24 días de recuerdos, música y detalles hechos especialmente para {recipient}",
        "recipientName": recipient,
        "senderName": sender,
        "introEnabled": True,
        "introBadge": "Un detalle especial para ti",
        "introTitle": f"Para {recipient}",
        "introText": (
            "Preparé este pequeño rincón lleno de recuerdos, canciones que me recuerdan a ti, "
            "notas de voz y sorpresas. Cada puerta guarda un pedacito de nuestra historia."
        ),
        "introPhrases": f"~Para {recipient}, con todo mi amor\n~24 días de recuerdos juntos\n~Toca para abrir nuestro mundo",
        "introTypewriter": True,
        "introButtonText": "Click para entrar",
        "introBgImage": "",
        "introBgVideo": "",
        "themeId": "pure-alabaster",
        "colors": {
            "bgPrimary": "#fafafa",
            "bgSecondary": "#f0f0f3",
            "surface": "#ffffff",
            "accent": "#111111",
            "accentSecondary": "#e11d48",
            "titleColor": "#0f0f12",
            "textPrimary": "#18181b",
            "textMuted": "#71717a",
        },
        "customBgImage": "",
        "customBgVideo": "",
        "bgBlur": 4,
        "bgOverlayOpacity": 0.25,
        "displayFont": "Playfair Display",
        "bodyFont": "Plus Jakarta Sans",
        "titleScale": 1.0,
        "titleEffect": "glow",  # none | glow | shimmer | float
        "cardTilt3D": True,
        "cardGlassOpacity": 0.78,
        "cardBlur": 18,
        "cursorTrail": "sparkles",  # none | sparkles | hearts | snow
        "doorStyle": "minimal",
        "doorInitials": f"{(sender[:1] or 'T').upper()} & {(recipient[:1] or 'Y').upper()}",
        "totalDays": 24,
        "columns": 6,
        "shuffleDoors": False,
        "effectType": "snow",
        "effectIntensity": 45,
        "giftAnimation": "gift-box-3d",  # gift-box-3d | hearts-3d | envelope-3d | none
        "unlockMode": "december",  # "december" (strict date-lock) or "all"
        "lockedMessage": "¡Sin hacer trampa, mi amor! Esta sorpresa se desbloquea el {day} de diciembre.",
        "bgMusicUrl": "",
        "bgMusicTitle": "",
        "pinEnabled": True,
        "pinCode": "teamo24",
        "pinHint": "Una fecha o palabra especial nuestra",
        "footerNote": f"Hecho con todo mi corazón por {sender}",
    }


def make_starter_day(day_number: int, recipient: str, sender: str) -> tuple[Dict[str, Any], Dict[str, Any]]:
    door_icons = [
        "💌", "🎵", "📸", "✨", "🌙", "🌹", "🎙️", "🎁",
        "☕", "🎞️", "💫", "🎟️", "🕯️", "🎶", "🍫", "❄️",
        "🥂", "📖", "🌟", "💐", "🧸", "🎧", "🔥", "👑",
    ]
    door = {
        "label": f"Día {day_number}",
        "subtitle": "Toca para abrir" if day_number > 1 else "Empieza aquí",
        "icon": door_icons[(day_number - 1) % len(door_icons)],
        "coverImage": "",
        "accentColor": "",
    }

    if day_number == 1:
        canvas = {
            "width": 760,
            "height": 560,
            "bgType": "gradient",
            "bgColor": "#ffffff",
            "bgGradient": "linear-gradient(145deg, #ffffff 0%, #f6f5f9 60%, #fdf2f6 100%)",
            "bgImage": "",
            "pattern": "dots",
            "elements": [
                {
                    "id": f"el-d1-badge",
                    "type": "text",
                    "x": 220,
                    "y": 38,
                    "w": 320,
                    "h": 40,
                    "rotation": 0,
                    "z": 2,
                    "content": "✦ DÍA 1 · BIENVENIDA ✦",
                    "fontFamily": "Inter",
                    "fontSize": 13,
                    "color": "#52525b",
                    "bgColor": "#f4f4f5",
                    "align": "center",
                    "bold": True,
                    "italic": False,
                    "radius": 999,
                    "opacity": 1,
                },
                {
                    "id": f"el-d1-title",
                    "type": "text",
                    "x": 85,
                    "y": 94,
                    "w": 590,
                    "h": 78,
                    "rotation": 0,
                    "z": 3,
                    "content": f"¡Bienvenida, {recipient}!",
                    "fontFamily": "Playfair Display",
                    "fontSize": 44,
                    "color": "#111111",
                    "bgColor": "transparent",
                    "align": "center",
                    "bold": True,
                    "italic": True,
                    "radius": 0,
                    "opacity": 1,
                },
                {
                    "id": f"el-d1-note",
                    "type": "text",
                    "x": 96,
                    "y": 192,
                    "w": 568,
                    "h": 176,
                    "rotation": 0,
                    "z": 4,
                    "content": (
                        "Este calendario es un pedacito de todo lo que siento por ti.\n\n"
                        "Puedes editar este lienzo como en Canva: arrastra textos, cambia cualquier color, "
                        "sube tus fotos favoritas, agrega canciones, graba notas de voz o crea cupones canjeables."
                    ),
                    "fontFamily": "Plus Jakarta Sans",
                    "fontSize": 17,
                    "color": "#3f3f46",
                    "bgColor": "#ffffff",
                    "align": "center",
                    "bold": False,
                    "italic": False,
                    "radius": 18,
                    "opacity": 1,
                },
                {
                    "id": f"el-d1-coupon",
                    "type": "coupon",
                    "x": 165,
                    "y": 400,
                    "w": 430,
                    "h": 115,
                    "rotation": -1.2,
                    "z": 5,
                    "title": "Vale por una cita sorpresa",
                    "description": "Canjeable cuando tú quieras · Con cena y postre incluidos",
                    "code": "AMOR-01",
                    "accent": "#f472b6",
                    "bgColor": "#18181b",
                    "opacity": 1,
                },
                {
                    "id": f"el-d1-st1",
                    "type": "sticker",
                    "x": 635,
                    "y": 65,
                    "w": 68,
                    "h": 68,
                    "rotation": 14,
                    "z": 6,
                    "sticker": "✨",
                    "opacity": 0.95,
                },
                {
                    "id": f"el-d1-st2",
                    "type": "sticker",
                    "x": 58,
                    "y": 415,
                    "w": 68,
                    "h": 68,
                    "rotation": -12,
                    "z": 7,
                    "sticker": "🤍",
                    "opacity": 0.95,
                },
            ],
        }
    else:
        canvas = {
            "width": 760,
            "height": 560,
            "bgType": "gradient",
            "bgColor": "#ffffff",
            "bgGradient": "linear-gradient(145deg, #ffffff 0%, #f5f5f7 100%)",
            "bgImage": "",
            "pattern": "dots",
            "elements": [
                {
                    "id": f"el-d{day_number}-title",
                    "type": "text",
                    "x": 110,
                    "y": 140,
                    "w": 540,
                    "h": 74,
                    "rotation": 0,
                    "z": 2,
                    "content": f"Sorpresa del Día {day_number}",
                    "fontFamily": "Playfair Display",
                    "fontSize": 38,
                    "color": "#111111",
                    "bgColor": "transparent",
                    "align": "center",
                    "bold": True,
                    "italic": False,
                    "radius": 0,
                    "opacity": 1,
                },
                {
                    "id": f"el-d{day_number}-msg",
                    "type": "text",
                    "x": 135,
                    "y": 236,
                    "w": 490,
                    "h": 140,
                    "rotation": 0,
                    "z": 3,
                    "content": (
                        f"Haz doble clic aquí para escribir tu mensaje del día {day_number}, "
                        "o usa el panel izquierdo para añadir fotos, canciones, notas de voz y stickers."
                    ),
                    "fontFamily": "Plus Jakarta Sans",
                    "fontSize": 17,
                    "color": "#52525b",
                    "bgColor": "#ffffff",
                    "align": "center",
                    "bold": False,
                    "italic": False,
                    "radius": 16,
                    "opacity": 1,
                },
                {
                    "id": f"el-d{day_number}-sign",
                    "type": "text",
                    "x": 230,
                    "y": 416,
                    "w": 300,
                    "h": 54,
                    "rotation": -2,
                    "z": 4,
                    "content": f"Con amor, {sender}",
                    "fontFamily": "Dancing Script",
                    "fontSize": 34,
                    "color": "#e11d48",
                    "bgColor": "transparent",
                    "align": "center",
                    "bold": False,
                    "italic": False,
                    "radius": 0,
                    "opacity": 1,
                },
            ],
        }

    return door, canvas


def ensure_days_for_calendar(
    conn: DBConnection,
    calendar_id: int,
    total_days: int,
    recipient: str,
    sender: str,
) -> None:
    existing = {
        row["day_number"]
        for row in conn.execute(
            "SELECT day_number FROM days WHERE calendar_id = ?", (calendar_id,)
        ).fetchall()
    }
    now = int(time.time())
    for num in range(1, total_days + 1):
        if num not in existing:
            door, canvas = make_starter_day(num, recipient, sender)
            conn.execute(
                """
                INSERT INTO days (calendar_id, day_number, door_json, canvas_json, updated_at)
                VALUES (?, ?, ?, ?, ?)
                """,
                (calendar_id, num, dump_json_enc(door), dump_json_enc(canvas), now),
            )


# ---------------------------------------------------------------------------
# Auth API Routes
# ---------------------------------------------------------------------------

async def api_register(request: web.Request) -> web.Response:
    try:
        data = await request.json()
    except Exception:
        return web.json_response({"error": "JSON inválido."}, status=400)

    username = (data.get("username") or "").strip()
    display_name = (data.get("displayName") or username).strip()
    password = data.get("password") or ""

    if not re.match(r"^[a-zA-Z0-9._-]{3,32}$", username):
        return web.json_response(
            {"error": "El usuario debe tener entre 3 y 32 caracteres (letras, números, . _ -)."},
            status=400,
        )
    if len(password) < 6:
        return web.json_response(
            {"error": "La contraseña debe tener al menos 6 caracteres."},
            status=400,
        )
    if len(display_name) < 1 or len(display_name) > 60:
        return web.json_response({"error": "Nombre inválido."}, status=400)

    pw_hash, salt = hash_password(password)
    now = int(time.time())
    conn = get_db()
    try:
        user_id = conn.insert_returning_id(
            """
            INSERT INTO users (username, display_name, password_hash, salt, created_at)
            VALUES (?, ?, ?, ?, ?)
            """,
            (username, display_name, pw_hash, salt, now),
        )
        token = secrets.token_urlsafe(32)
        conn.execute(
            "INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)",
            (token, user_id, now + SESSION_TTL),
        )
        conn.commit()
    except Exception as exc:
        if is_unique_violation(exc):
            return web.json_response(
                {"error": "Ese nombre de usuario ya está en uso. Prueba con otro."},
                status=409,
            )
        raise
    finally:
        conn.close()

    resp = web.json_response(
        {
            "user": {
                "id": user_id,
                "username": username,
                "display_name": display_name,
            }
        },
        status=201,
    )
    resp.set_cookie(
        SESSION_COOKIE,
        token,
        max_age=SESSION_TTL,
        httponly=True,
        secure=is_https_request(request),
        samesite="Lax",
        path="/",
    )
    return resp


async def api_login(request: web.Request) -> web.Response:
    if is_rate_limited(request, "login"):
        return web.json_response(
            {"error": "Demasiados intentos fallidos. Espera unos minutos e intenta de nuevo."},
            status=429,
        )
    try:
        data = await request.json()
    except Exception:
        return web.json_response({"error": "JSON inválido."}, status=400)

    username = (data.get("username") or "").strip()
    password = data.get("password") or ""

    conn = get_db()
    try:
        row = conn.execute(
            "SELECT * FROM users WHERE LOWER(username) = LOWER(?)", (username,)
        ).fetchone()
        if not row or not verify_password(password, row["password_hash"], row["salt"]):
            record_auth_failure(request, "login")
            return web.json_response(
                {"error": "Usuario o contraseña incorrectos."}, status=401
            )

        token = secrets.token_urlsafe(32)
        now = int(time.time())
        conn.execute(
            "INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)",
            (token, row["id"], now + SESSION_TTL),
        )
        conn.commit()
        user_payload = {
            "id": row["id"],
            "username": row["username"],
            "display_name": row["display_name"],
        }
    finally:
        conn.close()

    resp = web.json_response({"user": user_payload})
    resp.set_cookie(
        SESSION_COOKIE,
        token,
        max_age=SESSION_TTL,
        httponly=True,
        secure=is_https_request(request),
        samesite="Lax",
        path="/",
    )
    return resp


async def api_logout(request: web.Request) -> web.Response:
    token = request.cookies.get(SESSION_COOKIE)
    if token:
        conn = get_db()
        try:
            conn.execute("DELETE FROM sessions WHERE token = ?", (token,))
            conn.commit()
        finally:
            conn.close()
    resp = web.json_response({"ok": True})
    resp.del_cookie(SESSION_COOKIE, path="/")
    return resp


async def api_me(request: web.Request) -> web.Response:
    user = get_current_user(request)
    return web.json_response({"user": user})


# ---------------------------------------------------------------------------
# Calendar CRUD Routes (Authenticated Creator)
# ---------------------------------------------------------------------------

async def api_list_calendars(request: web.Request) -> web.Response:
    user = require_user(request)
    conn = get_db()
    try:
        rows = conn.execute(
            """
            SELECT c.id, c.slug, c.title, c.settings_json, c.created_at, c.updated_at,
                   (SELECT COUNT(*) FROM days d WHERE d.calendar_id = c.id AND d.opened_at IS NOT NULL) AS opened_count,
                   (SELECT COUNT(*) FROM days d WHERE d.calendar_id = c.id AND d.reaction_json IS NOT NULL) AS reactions_count
            FROM calendars c
            WHERE c.user_id = ?
            ORDER BY c.updated_at DESC
            """,
            (user["id"],),
        ).fetchall()
        calendars = []
        for r in rows:
            settings = load_json_enc(r["settings_json"], {})
            calendars.append(
                {
                    "id": r["id"],
                    "slug": r["slug"],
                    "title": r["title"],
                    "settings": settings,
                    "opened_count": r["opened_count"],
                    "reactions_count": r["reactions_count"],
                    "created_at": r["created_at"],
                    "updated_at": r["updated_at"],
                }
            )
        return web.json_response({"calendars": calendars})
    finally:
        conn.close()


async def api_create_calendar(request: web.Request) -> web.Response:
    user = require_user(request)
    try:
        data = await request.json()
    except Exception:
        data = {}

    title = (data.get("title") or "Nuestro Calendario de Adviento").strip()[:100]
    recipient = (data.get("recipientName") or "Mi Amor").strip()[:60]
    sender = (data.get("senderName") or user["display_name"]).strip()[:60]
    total_days = max(1, min(31, int(data.get("totalDays") or 24)))
    theme_id = data.get("themeId") or "pure-alabaster"
    pin_code = (data.get("pinCode") or "").strip()[:60]
    pin_hint = (data.get("pinHint") or "Una palabra o fecha especial nuestra").strip()[:120]

    if len(pin_code) < 3:
        return web.json_response(
            {"error": "Debes definir una contraseña de al menos 3 caracteres para el enlace."},
            status=400,
        )

    settings = default_calendar_settings(title, recipient, sender)
    settings["totalDays"] = total_days
    settings["themeId"] = theme_id
    settings["pinEnabled"] = True
    settings["pinCode"] = pin_code
    settings["pinHint"] = pin_hint
    if isinstance(data.get("colors"), dict):
        settings["colors"].update(data["colors"])

    slug = slugify(title)
    now = int(time.time())

    conn = get_db()
    try:
        cal_id = conn.insert_returning_id(
            """
            INSERT INTO calendars (user_id, slug, title, settings_json, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (user["id"], slug, title, dump_json_enc(settings), now, now),
        )
        ensure_days_for_calendar(conn, cal_id, total_days, recipient, sender)
        conn.commit()
    finally:
        conn.close()

    return web.json_response(
        {
            "calendar": {
                "id": cal_id,
                "slug": slug,
                "title": title,
                "settings": settings,
                "created_at": now,
                "updated_at": now,
            }
        },
        status=201,
    )


async def api_get_calendar(request: web.Request) -> web.Response:
    user = require_user(request)
    cal_id = int(request.match_info["id"])
    conn = get_db()
    try:
        cal = conn.execute(
            "SELECT * FROM calendars WHERE id = ? AND user_id = ?",
            (cal_id, user["id"]),
        ).fetchone()
        if not cal:
            return web.json_response({"error": "Calendario no encontrado."}, status=404)

        settings = load_json_enc(cal["settings_json"], {})
        total_days = int(settings.get("totalDays", 24))
        ensure_days_for_calendar(
            conn,
            cal_id,
            total_days,
            settings.get("recipientName", "Mi Amor"),
            settings.get("senderName", user["display_name"]),
        )
        conn.commit()

        days_rows = conn.execute(
            """
            SELECT day_number, door_json, canvas_json, opened_at, reaction_json, redeemed_coupons_json, interactions_json, updated_at
            FROM days
            WHERE calendar_id = ? AND day_number <= ?
            ORDER BY day_number ASC
            """,
            (cal_id, total_days),
        ).fetchall()

        days = [
            {
                "day_number": r["day_number"],
                "door": load_json_enc(r["door_json"], {}),
                "canvas": load_json_enc(r["canvas_json"], {}),
                "opened_at": r["opened_at"],
                "reaction": load_json_enc(r["reaction_json"], None),
                "redeemed_coupons": load_json_enc(r["redeemed_coupons_json"], []),
                "interactions": load_json_enc(r["interactions_json"], {}),
                "updated_at": r["updated_at"],
            }
            for r in days_rows
        ]

        return web.json_response(
            {
                "calendar": {
                    "id": cal["id"],
                    "slug": cal["slug"],
                    "title": cal["title"],
                    "settings": settings,
                    "created_at": cal["created_at"],
                    "updated_at": cal["updated_at"],
                },
                "days": days,
            }
        )
    finally:
        conn.close()


async def api_update_calendar(request: web.Request) -> web.Response:
    user = require_user(request)
    cal_id = int(request.match_info["id"])
    try:
        data = await request.json()
    except Exception:
        return web.json_response({"error": "JSON inválido."}, status=400)

    conn = get_db()
    try:
        cal = conn.execute(
            "SELECT * FROM calendars WHERE id = ? AND user_id = ?",
            (cal_id, user["id"]),
        ).fetchone()
        if not cal:
            return web.json_response({"error": "Calendario no encontrado."}, status=404)

        settings = load_json_enc(cal["settings_json"], {})
        prev_pin = (settings.get("pinCode") or "").strip() or "teamo24"
        incoming_settings = data.get("settings")
        if isinstance(incoming_settings, dict):
            settings.update(incoming_settings)
        # Always enforce mandatory link password protection
        settings["pinEnabled"] = True
        new_pin = (settings.get("pinCode") or "").strip()[:60]
        settings["pinCode"] = new_pin if len(new_pin) >= 3 else prev_pin
        title = (data.get("title") or settings.get("title") or cal["title"]).strip()[:100]
        settings["title"] = title
        total_days = max(1, min(31, int(settings.get("totalDays") or 24)))
        settings["totalDays"] = total_days

        now = int(time.time())
        conn.execute(
            """
            UPDATE calendars
            SET title = ?, settings_json = ?, updated_at = ?
            WHERE id = ?
            """,
            (title, dump_json_enc(settings), now, cal_id),
        )
        ensure_days_for_calendar(
            conn,
            cal_id,
            total_days,
            settings.get("recipientName", "Mi Amor"),
            settings.get("senderName", user["display_name"]),
        )
        conn.commit()
        return web.json_response(
            {
                "calendar": {
                    "id": cal_id,
                    "slug": cal["slug"],
                    "title": title,
                    "settings": settings,
                    "updated_at": now,
                }
            }
        )
    finally:
        conn.close()


async def api_delete_calendar(request: web.Request) -> web.Response:
    user = require_user(request)
    cal_id = int(request.match_info["id"])
    conn = get_db()
    try:
        cur = conn.execute(
            "DELETE FROM calendars WHERE id = ? AND user_id = ?",
            (cal_id, user["id"]),
        )
        conn.commit()
        if cur.rowcount == 0:
            return web.json_response({"error": "Calendario no encontrado."}, status=404)
        return web.json_response({"ok": True})
    finally:
        conn.close()


async def api_sync_calendar(request: web.Request) -> web.Response:
    """Batch-save calendar settings and any modified days in ONE single DB transaction (chunk save)."""
    user = require_user(request)
    cal_id = int(request.match_info["id"])
    try:
        data = await request.json()
    except Exception:
        return web.json_response({"error": "JSON inválido."}, status=400)

    conn = get_db()
    try:
        cal = conn.execute(
            "SELECT * FROM calendars WHERE id = ? AND user_id = ?",
            (cal_id, user["id"]),
        ).fetchone()
        if not cal:
            return web.json_response({"error": "Calendario no encontrado."}, status=404)

        now = int(time.time())
        settings = load_json_enc(cal["settings_json"], {})
        title = cal["title"]

        incoming_settings = data.get("settings")
        if isinstance(incoming_settings, dict):
            prev_pin = (settings.get("pinCode") or "").strip() or "teamo24"
            settings.update(incoming_settings)
            settings["pinEnabled"] = True
            new_pin = (settings.get("pinCode") or "").strip()[:60]
            settings["pinCode"] = new_pin if len(new_pin) >= 3 else prev_pin
            title = (data.get("title") or settings.get("title") or cal["title"]).strip()[:100]
            settings["title"] = title
            total_days = max(1, min(31, int(settings.get("totalDays") or 24)))
            settings["totalDays"] = total_days

            conn.execute(
                "UPDATE calendars SET title = ?, settings_json = ?, updated_at = ? WHERE id = ?",
                (title, dump_json_enc(settings), now, cal_id),
            )
            ensure_days_for_calendar(
                conn,
                cal_id,
                total_days,
                settings.get("recipientName", "Mi Amor"),
                settings.get("senderName", user["display_name"]),
            )

        incoming_days = data.get("days")
        saved_days = []
        if isinstance(incoming_days, list):
            for item in incoming_days:
                if not isinstance(item, dict):
                    continue
                day_num = item.get("day_number")
                if not isinstance(day_num, int) or day_num < 1 or day_num > 31:
                    continue
                row = conn.execute(
                    "SELECT door_json, canvas_json FROM days WHERE calendar_id = ? AND day_number = ?",
                    (cal_id, day_num),
                ).fetchone()
                if not row:
                    continue
                door = item.get("door") if isinstance(item.get("door"), dict) else load_json_enc(row["door_json"], {})
                canvas = item.get("canvas") if isinstance(item.get("canvas"), dict) else load_json_enc(row["canvas_json"], {})
                conn.execute(
                    """
                    UPDATE days
                    SET door_json = ?, canvas_json = ?, updated_at = ?
                    WHERE calendar_id = ? AND day_number = ?
                    """,
                    (dump_json_enc(door), dump_json_enc(canvas), now, cal_id, day_num),
                )
                saved_days.append(day_num)

        if saved_days and not isinstance(incoming_settings, dict):
            conn.execute("UPDATE calendars SET updated_at = ? WHERE id = ?", (now, cal_id))

        conn.commit()
        return web.json_response(
            {
                "ok": True,
                "title": title,
                "saved_days": saved_days,
                "updated_at": now,
            }
        )
    finally:
        conn.close()


async def api_update_day(request: web.Request) -> web.Response:
    user = require_user(request)
    cal_id = int(request.match_info["id"])
    day_number = int(request.match_info["day_number"])
    try:
        data = await request.json()
    except Exception:
        return web.json_response({"error": "JSON inválido."}, status=400)

    conn = get_db()
    try:
        cal = conn.execute(
            "SELECT id FROM calendars WHERE id = ? AND user_id = ?",
            (cal_id, user["id"]),
        ).fetchone()
        if not cal:
            return web.json_response({"error": "Calendario no encontrado."}, status=404)

        row = conn.execute(
            "SELECT * FROM days WHERE calendar_id = ? AND day_number = ?",
            (cal_id, day_number),
        ).fetchone()
        if not row:
            return web.json_response({"error": "Día no encontrado."}, status=404)

        door = data.get("door") if isinstance(data.get("door"), dict) else load_json_enc(row["door_json"], {})
        canvas = data.get("canvas") if isinstance(data.get("canvas"), dict) else load_json_enc(row["canvas_json"], {})
        now = int(time.time())

        conn.execute(
            """
            UPDATE days
            SET door_json = ?, canvas_json = ?, updated_at = ?
            WHERE calendar_id = ? AND day_number = ?
            """,
            (dump_json_enc(door), dump_json_enc(canvas), now, cal_id, day_number),
        )
        conn.execute("UPDATE calendars SET updated_at = ? WHERE id = ?", (now, cal_id))
        conn.commit()
        return web.json_response({"ok": True, "updated_at": now})
    finally:
        conn.close()


async def api_reset_calendar_progress(request: web.Request) -> web.Response:
    user = require_user(request)
    cal_id = int(request.match_info["id"])
    conn = get_db()
    try:
        cal = conn.execute(
            "SELECT id FROM calendars WHERE id = ? AND user_id = ?",
            (cal_id, user["id"]),
        ).fetchone()
        if not cal:
            return web.json_response({"error": "Calendario no encontrado."}, status=404)
        conn.execute(
            """
            UPDATE days
            SET opened_at = NULL, reaction_json = NULL, redeemed_coupons_json = '[]', interactions_json = '{}'
            WHERE calendar_id = ?
            """,
            (cal_id,),
        )
        conn.commit()
        return web.json_response({"ok": True})
    finally:
        conn.close()


# ---------------------------------------------------------------------------
# Media Upload & Streaming Routes
# ---------------------------------------------------------------------------

def infer_media_kind(mime_type: str, ext: str) -> str:
    if mime_type.startswith("image/") or ext in {".jpg", ".jpeg", ".png", ".gif", ".webp", ".svg", ".avif"}:
        return "image"
    if mime_type.startswith("video/") or ext in {".mp4", ".mov", ".m4v"}:
        return "video"
    return "audio"


def _persist_media_sync(
    user_id: int,
    calendar_id: Optional[int],
    safe_filename: str,
    original_name: str,
    mime_type: str,
    media_kind: str,
    size_bytes: int,
    saved_path: Path,
    now: int,
) -> int:
    """
    Insert media metadata and stream-encrypt file into 512 KB PostgreSQL chunks
    in a worker thread so peak RAM stays tiny (<2 MB) and aiohttp never blocks!
    """
    conn = get_db()
    try:
        if calendar_id is not None:
            cal_ok = conn.execute(
                "SELECT id FROM calendars WHERE id = ? AND user_id = ?",
                (calendar_id, user_id),
            ).fetchone()
            if not cal_ok:
                calendar_id = None

        media_id = conn.insert_returning_id(
            """
            INSERT INTO media_files (user_id, calendar_id, filename, original_name, mime_type, media_kind, size_bytes, data_blob, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (user_id, calendar_id, safe_filename, original_name, mime_type, media_kind, size_bytes, None, now),
        )
        conn.commit()

        # Stream-encrypt file in 512 KB chunks for PostgreSQL persistence without OOM spikes
        if USE_POSTGRES and size_bytes <= MAX_DB_BLOB_BYTES:
            try:
                idx = 0
                with saved_path.open("rb") as f:
                    while True:
                        raw_chunk = f.read(MEDIA_CHUNK_SIZE)
                        if not raw_chunk:
                            break
                        enc_chunk = encrypt_bytes(raw_chunk)
                        del raw_chunk
                        conn.execute(
                            "INSERT INTO media_chunks (media_id, chunk_index, chunk_blob) VALUES (?, ?, ?)",
                            (media_id, idx, enc_chunk),
                        )
                        del enc_chunk
                        conn.commit()
                        idx += 1
            except Exception as chunk_exc:
                # Non-fatal: file is already safely written to disk & metadata saved!
                print(f"[upload] Chunked DB persistence warning ({safe_filename}): {chunk_exc}")
                try:
                    conn._conn.rollback()
                except Exception:
                    pass
            finally:
                gc.collect()

        return media_id
    finally:
        conn.close()


def _restore_media_from_db_sync(media_id: int, legacy_blob: Any, file_path: Path) -> bool:
    """Restore a media file from 512 KB encrypted chunks (or legacy data_blob) off the event loop."""
    UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
    tmp_path = file_path.with_suffix(file_path.suffix + ".part")
    conn = get_db()
    try:
        rows = conn.execute(
            "SELECT chunk_index, chunk_blob FROM media_chunks WHERE media_id = ? ORDER BY chunk_index ASC",
            (media_id,),
        ).fetchall()
        if rows:
            with tmp_path.open("wb") as out:
                for r in rows:
                    plain = decrypt_bytes(bytes(r["chunk_blob"]))
                    if plain:
                        out.write(plain)
            tmp_path.replace(file_path)
            return True

        if legacy_blob:
            plain_bytes = decrypt_bytes(bytes(legacy_blob))
            if plain_bytes is not None:
                tmp_path.write_bytes(plain_bytes)
                tmp_path.replace(file_path)
                return True
        return False
    except Exception as exc:
        tmp_path.unlink(missing_ok=True)
        print(f"[serve_upload] restore warning: {exc}")
        return False
    finally:
        conn.close()


async def api_upload_media(request: web.Request) -> web.Response:
    user = require_user(request)
    UPLOADS_DIR.mkdir(parents=True, exist_ok=True)

    try:
        reader = await request.multipart()
    except Exception as exc:
        return web.json_response({"error": f"Solicitud multipart inválida: {exc}"}, status=400)

    calendar_id = None
    custom_kind = None
    saved_tmp: Optional[Path] = None
    original_name = "archivo"
    ext = ""
    mime_type = "application/octet-stream"
    size_bytes = 0

    try:
        while True:
            part = await reader.next()
            if part is None:
                break
            if part.name == "calendarId":
                val = (await part.text()).strip()
                if val.isdigit():
                    calendar_id = int(val)
            elif part.name == "kind":
                custom_kind = (await part.text()).strip()
            elif part.name == "file" and saved_tmp is None:
                original_name = Path(part.filename or "archivo").name
                ext = Path(original_name).suffix.lower()
                mime_type = (
                    part.headers.get("Content-Type")
                    or mimetypes.guess_type(original_name)[0]
                    or "application/octet-stream"
                ).split(";")[0].strip().lower()

                if not ext:
                    guessed = mimetypes.guess_extension(mime_type) or ""
                    ext = guessed.lower()
                    if not ext and "webm" in mime_type:
                        ext = ".webm"
                    elif not ext and "mpeg" in mime_type:
                        ext = ".mp3"
                    elif not ext and "gif" in mime_type:
                        ext = ".gif"

                if ext not in ALLOWED_EXTENSIONS and not mime_type.startswith(ALLOWED_MIME_PREFIXES):
                    return web.json_response(
                        {"error": f"Tipo de archivo no permitido ({mime_type or ext}). Sube imágenes, GIFs, audios o videos."},
                        status=400,
                    )

                safe_filename = f"{user['id']}_{int(time.time())}_{secrets.token_hex(8)}{ext or '.bin'}"
                saved_tmp = UPLOADS_DIR / safe_filename
                with saved_tmp.open("wb") as f:
                    while True:
                        chunk = await part.read_chunk(65536)
                        if not chunk:
                            break
                        size_bytes += len(chunk)
                        if size_bytes > MAX_UPLOAD_BYTES:
                            f.close()
                            saved_tmp.unlink(missing_ok=True)
                            return web.json_response(
                                {"error": "El archivo supera el límite máximo de 60 MB."},
                                status=413,
                            )
                        f.write(chunk)
    except Exception as exc:
        if saved_tmp:
            saved_tmp.unlink(missing_ok=True)
        return web.json_response({"error": f"Error leyendo el archivo subido: {exc}"}, status=500)

    if saved_tmp is None or not saved_tmp.is_file():
        return web.json_response({"error": "No se recibió ningún archivo."}, status=400)

    safe_filename = saved_tmp.name
    media_kind = (
        custom_kind
        if custom_kind in {"image", "audio", "video", "voice"}
        else infer_media_kind(mime_type, ext)
    )
    now = int(time.time())

    try:
        media_id = await asyncio.to_thread(
            _persist_media_sync,
            user["id"],
            calendar_id,
            safe_filename,
            original_name,
            mime_type,
            media_kind,
            size_bytes,
            saved_tmp,
            now,
        )
    except Exception as exc:
        saved_tmp.unlink(missing_ok=True)
        print(f"[upload] Fatal DB error: {type(exc).__name__}: {exc}")
        return web.json_response(
            {"error": f"Error al guardar archivo ({type(exc).__name__}): {exc}"},
            status=500,
        )

    if len(_MEDIA_OWNER_CACHE) > 1000:
        _MEDIA_OWNER_CACHE.clear()
    _MEDIA_OWNER_CACHE[safe_filename] = user["id"]

    return web.json_response(
        {
            "media": {
                "id": media_id,
                "filename": safe_filename,
                "url": f"/uploads/{safe_filename}",
                "original_name": original_name,
                "mime_type": mime_type,
                "media_kind": media_kind,
                "size_bytes": size_bytes,
                "created_at": now,
            }
        },
        status=201,
    )


async def api_list_media(request: web.Request) -> web.Response:
    user = require_user(request)
    conn = get_db()
    try:
        rows = conn.execute(
            """
            SELECT id, filename, original_name, mime_type, media_kind, size_bytes, created_at
            FROM media_files
            WHERE user_id = ?
            ORDER BY created_at DESC
            LIMIT 200
            """,
            (user["id"],),
        ).fetchall()
        items = [
            {
                "id": r["id"],
                "filename": r["filename"],
                "url": f"/uploads/{r['filename']}",
                "original_name": r["original_name"],
                "mime_type": r["mime_type"],
                "media_kind": r["media_kind"],
                "size_bytes": r["size_bytes"],
                "created_at": r["created_at"],
            }
            for r in rows
        ]
        return web.json_response({"media": items})
    finally:
        conn.close()


async def api_delete_media(request: web.Request) -> web.Response:
    user = require_user(request)
    media_id = int(request.match_info["id"])
    conn = get_db()
    try:
        row = conn.execute(
            "SELECT filename FROM media_files WHERE id = ? AND user_id = ?",
            (media_id, user["id"]),
        ).fetchone()
        if not row:
            return web.json_response({"error": "Archivo no encontrado."}, status=404)
        conn.execute("DELETE FROM media_files WHERE id = ?", (media_id,))
        conn.commit()
        (UPLOADS_DIR / row["filename"]).unlink(missing_ok=True)
        return web.json_response({"ok": True})
    finally:
        conn.close()


def _has_media_access(request: web.Request, media_row: Any, conn: DBConnection) -> bool:
    """Verify requester either owns the file or holds a valid signed calendar-unlock cookie."""
    current_user = get_current_user(request)
    if current_user and current_user["id"] == media_row["user_id"]:
        return True

    unlock_tok = request.cookies.get(UNLOCK_COOKIE)
    if not unlock_tok:
        return False

    cals = conn.execute(
        "SELECT id, settings_json FROM calendars WHERE user_id = ?", (media_row["user_id"],)
    ).fetchall()
    for cal in cals:
        s = load_json_enc(cal["settings_json"], {})
        pin = (s.get("pinCode") or "").strip() or "teamo24"
        if verify_calendar_unlock_token(unlock_tok, cal["id"], pin):
            return True
    return False


async def serve_upload(request: web.Request) -> web.StreamResponse:
    filename = Path(request.match_info["filename"]).name
    file_path = (UPLOADS_DIR / filename).resolve()
    if not str(file_path).startswith(str(UPLOADS_DIR.resolve())):
        raise web.HTTPNotFound()

    # Fast path: if file exists on disk AND owner matches logged-in user in memory cache, skip DB query!
    current_user = get_current_user(request)
    cached_owner = _MEDIA_OWNER_CACHE.get(filename)
    authorized = bool(current_user and cached_owner and current_user["id"] == cached_owner and file_path.is_file())

    if not authorized:
        media_id = None
        legacy_blob = None
        conn = get_db()
        try:
            row = conn.execute(
                "SELECT id, user_id, calendar_id, data_blob FROM media_files WHERE filename = ?",
                (filename,),
            ).fetchone()
            if not row:
                raise web.HTTPNotFound()
            _MEDIA_OWNER_CACHE[filename] = row["user_id"]
            if not _has_media_access(request, row, conn):
                return web.json_response(
                    {"error": "Archivo privado. Debes desbloquear el calendario con su contraseña."},
                    status=403,
                )
            media_id = row["id"]
            legacy_blob = row["data_blob"]
        finally:
            conn.close()

        # If local disk was wiped (e.g. Render redeploy), restore decrypted chunks off event loop
        if not file_path.is_file() and media_id is not None:
            await asyncio.to_thread(_restore_media_from_db_sync, media_id, legacy_blob, file_path)

    if not file_path.is_file():
        raise web.HTTPNotFound()

    file_size = file_path.stat().st_size
    mime_type = mimetypes.guess_type(str(file_path))[0] or "application/octet-stream"
    range_header = request.headers.get("Range")

    if range_header and range_header.startswith("bytes="):
        parts = range_header.replace("bytes=", "").split("-")
        start = int(parts[0]) if parts[0] else 0
        end = int(parts[1]) if len(parts) > 1 and parts[1] else file_size - 1
        end = min(end, file_size - 1)
        if start > end or start >= file_size:
            return web.Response(status=416, headers={"Content-Range": f"bytes */{file_size}"})
        length = end - start + 1
        resp = web.StreamResponse(
            status=206,
            headers={
                "Content-Type": mime_type,
                "Content-Range": f"bytes {start}-{end}/{file_size}",
                "Accept-Ranges": "bytes",
                "Content-Length": str(length),
                "Cache-Control": "private, max-age=3600",
            },
        )
        await resp.prepare(request)
        with file_path.open("rb") as f:
            f.seek(start)
            remaining = length
            while remaining > 0:
                chunk = f.read(min(65536, remaining))
                if not chunk:
                    break
                await resp.write(chunk)
                remaining -= len(chunk)
        await resp.write_eof()
        return resp

    resp = web.FileResponse(
        file_path,
        headers={
            "Content-Type": mime_type,
            "Accept-Ranges": "bytes",
            "Cache-Control": "private, max-age=3600",
        },
    )
    return resp


# ---------------------------------------------------------------------------
# Public / Recipient Calendar Routes (/api/public/{slug})
# ---------------------------------------------------------------------------

def sanitize_public_settings(settings: Dict[str, Any]) -> Dict[str, Any]:
    clean = dict(settings)
    clean["pinRequired"] = True
    clean["pinEnabled"] = True
    clean.pop("pinCode", None)
    return clean


def check_public_pin(request: web.Request, settings: Dict[str, Any]) -> bool:
    stored_pin = (settings.get("pinCode") or "").strip() or "teamo24"
    provided_pin = request.headers.get("X-Calendar-Pin", "").strip()
    if not provided_pin:
        return False
    return hmac.compare_digest(provided_pin, stored_pin)


def is_day_unlocked_server(day_number: int, settings: Dict[str, Any], request: web.Request) -> bool:
    if settings.get("unlockMode", "december") != "december":
        return True
    # Use client's timezone offset (minutes west of UTC, clamped to valid range) if provided, else UTC-5
    tz_offset_min = 300
    raw_tz = request.headers.get("X-Timezone-Offset")
    if raw_tz is not None:
        try:
            tz_offset_min = max(-840, min(840, int(raw_tz)))
        except ValueError:
            pass
    local_now = datetime.now(timezone.utc) - timedelta(minutes=tz_offset_min)
    return local_now.month == 12 and local_now.day >= day_number


async def api_public_calendar(request: web.Request) -> web.Response:
    slug = request.match_info["slug"]
    provided_pin = request.headers.get("X-Calendar-Pin", "").strip()

    if provided_pin and is_rate_limited(request, f"pin:{slug}"):
        return web.json_response(
            {"error": "Demasiados intentos de contraseña. Espera unos minutos."},
            status=429,
        )

    conn = get_db()
    try:
        cal = conn.execute("SELECT * FROM calendars WHERE slug = ?", (slug,)).fetchone()
        if not cal:
            return web.json_response({"error": "Calendario no encontrado."}, status=404)

        settings = load_json_enc(cal["settings_json"], {})
        current_user = get_current_user(request)
        is_owner = bool(current_user and current_user["id"] == cal["user_id"])

        # Mandatory password gate for every shared link (/c/<slug>)
        if not check_public_pin(request, settings):
            if provided_pin:
                record_auth_failure(request, f"pin:{slug}")
            return web.json_response(
                {
                    "lockedByPin": True,
                    "calendar": {
                        "slug": cal["slug"],
                        "title": cal["title"],
                        "settings": sanitize_public_settings(settings),
                    },
                }
            )

        total_days = int(settings.get("totalDays", 24))
        days_rows = conn.execute(
            """
            SELECT day_number, door_json, canvas_json, opened_at, reaction_json, redeemed_coupons_json, interactions_json
            FROM days
            WHERE calendar_id = ? AND day_number <= ?
            ORDER BY day_number ASC
            """,
            (cal["id"], total_days),
        ).fetchall()

        days = []
        for r in days_rows:
            unlocked = is_day_unlocked_server(r["day_number"], settings, request)
            days.append(
                {
                    "day_number": r["day_number"],
                    "door": load_json_enc(r["door_json"], {}),
                    "canvas": load_json_enc(r["canvas_json"], None) if unlocked else None,
                    "locked": not unlocked,
                    "opened_at": r["opened_at"] if unlocked else None,
                    "reaction": load_json_enc(r["reaction_json"], None) if unlocked else None,
                    "redeemed_coupons": load_json_enc(r["redeemed_coupons_json"], []) if unlocked else [],
                    "interactions": load_json_enc(r["interactions_json"], {}) if unlocked else {},
                }
            )

        resp = web.json_response(
            {
                "lockedByPin": False,
                "isOwner": is_owner,
                "calendar": {
                    "id": cal["id"],
                    "slug": cal["slug"],
                    "title": cal["title"],
                    "settings": sanitize_public_settings(settings),
                },
                "days": days,
            }
        )
        # Issue signed HttpOnly cookie so private /uploads/* media loads seamlessly without leaking publicly
        pin_secret = (settings.get("pinCode") or "").strip() or "teamo24"
        unlock_token = sign_calendar_unlock_token(cal["id"], pin_secret)
        resp.set_cookie(
            UNLOCK_COOKIE,
            unlock_token,
            max_age=86400 * 7,
            httponly=True,
            secure=is_https_request(request),
            samesite="Lax",
            path="/",
        )
        return resp
    finally:
        conn.close()


async def api_public_open_day(request: web.Request) -> web.Response:
    slug = request.match_info["slug"]
    day_number = int(request.match_info["day_number"])
    now = int(time.time())
    conn = get_db()
    try:
        cal = conn.execute("SELECT id, settings_json FROM calendars WHERE slug = ?", (slug,)).fetchone()
        if not cal:
            return web.json_response({"error": "Calendario no encontrado."}, status=404)
        settings = load_json_enc(cal["settings_json"], {})
        if not check_public_pin(request, settings):
            return web.json_response({"error": "Contraseña requerida."}, status=403)
        if not is_day_unlocked_server(day_number, settings, request):
            return web.json_response(
                {"error": f"Esta sorpresa se desbloquea el {day_number} de diciembre."},
                status=403,
            )
        conn.execute(
            """
            UPDATE days
            SET opened_at = COALESCE(opened_at, ?)
            WHERE calendar_id = ? AND day_number = ?
            """,
            (now, cal["id"], day_number),
        )
        conn.commit()
        return web.json_response({"ok": True, "opened_at": now})
    finally:
        conn.close()


async def api_public_react_day(request: web.Request) -> web.Response:
    slug = request.match_info["slug"]
    day_number = int(request.match_info["day_number"])
    try:
        data = await request.json()
    except Exception:
        return web.json_response({"error": "JSON inválido."}, status=400)

    emoji = (data.get("emoji") or "❤️")[:8]
    note = (data.get("note") or "").strip()[:500]
    reaction = {"emoji": emoji, "note": note, "at": int(time.time())}

    conn = get_db()
    try:
        cal = conn.execute("SELECT id, settings_json FROM calendars WHERE slug = ?", (slug,)).fetchone()
        if not cal:
            return web.json_response({"error": "Calendario no encontrado."}, status=404)
        settings = load_json_enc(cal["settings_json"], {})
        if not check_public_pin(request, settings):
            return web.json_response({"error": "Contraseña requerida."}, status=403)
        if not is_day_unlocked_server(day_number, settings, request):
            return web.json_response(
                {"error": f"Esta sorpresa se desbloquea el {day_number} de diciembre."},
                status=403,
            )
        conn.execute(
            "UPDATE days SET reaction_json = ? WHERE calendar_id = ? AND day_number = ?",
            (dump_json_enc(reaction), cal["id"], day_number),
        )
        conn.commit()
        return web.json_response({"ok": True, "reaction": reaction})
    finally:
        conn.close()


async def api_public_redeem_coupon(request: web.Request) -> web.Response:
    slug = request.match_info["slug"]
    day_number = int(request.match_info["day_number"])
    try:
        data = await request.json()
    except Exception:
        return web.json_response({"error": "JSON inválido."}, status=400)

    coupon_id = (data.get("couponId") or "").strip()
    if not coupon_id:
        return web.json_response({"error": "Falta couponId."}, status=400)

    conn = get_db()
    try:
        cal = conn.execute("SELECT id, settings_json FROM calendars WHERE slug = ?", (slug,)).fetchone()
        if not cal:
            return web.json_response({"error": "Calendario no encontrado."}, status=404)
        settings = load_json_enc(cal["settings_json"], {})
        if not check_public_pin(request, settings):
            return web.json_response({"error": "Contraseña requerida."}, status=403)
        if not is_day_unlocked_server(day_number, settings, request):
            return web.json_response(
                {"error": f"Esta sorpresa se desbloquea el {day_number} de diciembre."},
                status=403,
            )
        row = conn.execute(
            "SELECT redeemed_coupons_json FROM days WHERE calendar_id = ? AND day_number = ?",
            (cal["id"], day_number),
        ).fetchone()
        if not row:
            return web.json_response({"error": "Día no encontrado."}, status=404)

        redeemed = load_json_enc(row["redeemed_coupons_json"], [])
        if coupon_id not in redeemed:
            redeemed.append(coupon_id)
        conn.execute(
            "UPDATE days SET redeemed_coupons_json = ? WHERE calendar_id = ? AND day_number = ?",
            (dump_json_enc(redeemed), cal["id"], day_number),
        )
        conn.commit()
        return web.json_response({"ok": True, "redeemed_coupons": redeemed})
    finally:
        conn.close()


async def api_public_interact_day(request: web.Request) -> web.Response:
    """Save interactive element completions (couple quiz results & 3D photo puzzle completions)."""
    slug = request.match_info["slug"]
    day_number = int(request.match_info["day_number"])
    try:
        data = await request.json()
    except Exception:
        return web.json_response({"error": "JSON inválido."}, status=400)

    element_id = (data.get("elementId") or "").strip()[:80]
    payload = data.get("result")
    if not element_id or not isinstance(payload, dict):
        return web.json_response({"error": "Datos de interacción inválidos."}, status=400)

    conn = get_db()
    try:
        cal = conn.execute("SELECT id, settings_json FROM calendars WHERE slug = ?", (slug,)).fetchone()
        if not cal:
            return web.json_response({"error": "Calendario no encontrado."}, status=404)
        settings = load_json_enc(cal["settings_json"], {})
        if not check_public_pin(request, settings):
            return web.json_response({"error": "Contraseña requerida."}, status=403)
        if not is_day_unlocked_server(day_number, settings, request):
            return web.json_response(
                {"error": f"Esta sorpresa se desbloquea el {day_number} de diciembre."},
                status=403,
            )
        row = conn.execute(
            "SELECT interactions_json FROM days WHERE calendar_id = ? AND day_number = ?",
            (cal["id"], day_number),
        ).fetchone()
        if not row:
            return web.json_response({"error": "Día no encontrado."}, status=404)

        interactions = load_json_enc(row["interactions_json"], {})
        if not isinstance(interactions, dict):
            interactions = {}
        interactions[element_id] = {**payload, "at": int(time.time())}
        conn.execute(
            "UPDATE days SET interactions_json = ? WHERE calendar_id = ? AND day_number = ?",
            (dump_json_enc(interactions), cal["id"], day_number),
        )
        conn.commit()
        return web.json_response({"ok": True, "interactions": interactions})
    finally:
        conn.close()


# ---------------------------------------------------------------------------
# GIPHY & KLIPY GIF / Sticker Integration
# ---------------------------------------------------------------------------

CURATED_GIFS = [
    {"id": "l4pTdcifPZLpDjL1e", "title": "Corazones brillando", "tags": ["amor", "corazones", "love", "hearts", "cute", "san valentin"]},
    {"id": "M90mJvfWfd5mbUuULX", "title": "Osito mandando amor", "tags": ["amor", "osito", "beso", "cute", "love", "tierno", "corazones"]},
    {"id": "26BRv0ThflsHCqDrG", "title": "Corazones flotando", "tags": ["corazones", "amor", "rosa", "hearts", "estetica", "brillo"]},
    {"id": "MDJ9IbxxvDUQM", "title": "Gatito beso tierno", "tags": ["gatito", "beso", "kiss", "cat", "amor", "tierno"]},
    {"id": "l2QDM9Jnim1YVILXa", "title": "Abrazo tierno", "tags": ["abrazo", "hug", "amor", "cute", "pareja"]},
    {"id": "LpDmM2wSt6Hm5fKJVa", "title": "Corazón brillante", "tags": ["brillo", "sparkle", "corazon", "estetica", "amor", "chrome"]},
    {"id": "3o6fJ1BM7R2EBRDnxK", "title": "Nieve navideña", "tags": ["navidad", "nieve", "christmas", "invierno", "fondo", "estetica"]},
    {"id": "l0MYw0DsFJc0kU0Jq", "title": "Árbol de Navidad", "tags": ["navidad", "arbol", "christmas", "regalo", "luces"]},
    {"id": "l0MYt5jPR6QX5pnqM", "title": "Regalo sorpresa", "tags": ["regalo", "navidad", "sorpresa", "gift", "fiesta"]},
    {"id": "vFKqnCdLPNOKc", "title": "Gatito enamorado", "tags": ["gatito", "amor", "cat", "love", "tierno"]},
    {"id": "G3va31oEEnIkM", "title": "Beso en la mejilla", "tags": ["beso", "kiss", "pareja", "amor", "romance"]},
    {"id": "od5H3PmEG5EVq", "title": "Abrazo de pareja", "tags": ["pareja", "abrazo", "amor", "hug", "anime", "cute"]},
    {"id": "3o7aD2saalBwwftBIY", "title": "Brillos rosas estéticos", "tags": ["brillo", "estetica", "rosa", "sparkle", "fondo", "glitter"]},
    {"id": "U3qYN8S0j3bpK", "title": "Estrellas mágicas", "tags": ["estrellas", "noche", "magia", "brillo", "fondo", "estetica"]},
    {"id": "26tOZ42Mg6pbTUPHW", "title": "Fuegos artificiales", "tags": ["celebracion", "navidad", "brillo", "magia", "fuegos", "fondo"]},
]


def _curated_gif_items(query: str = "") -> list[Dict[str, Any]]:
    q = (query or "").strip().lower()
    items = []
    for g in CURATED_GIFS:
        if q:
            haystack = f"{g['title']} {' '.join(g['tags'])}".lower()
            tokens = [t for t in q.split() if t]
            if not any(tok in haystack for tok in tokens):
                continue
        gid = g["id"]
        items.append(
            {
                "id": f"curated:{gid}",
                "provider": "giphy",
                "title": g["title"],
                "previewUrl": f"https://media.giphy.com/media/{gid}/200w.gif",
                "url": f"https://media.giphy.com/media/{gid}/giphy.gif",
                "width": 320,
                "height": 240,
            }
        )
    return items


async def _fetch_giphy(
    session: aiohttp.ClientSession,
    api_key: str,
    query: str,
    kind: str,
    page: int,
    limit: int,
) -> tuple[list[Dict[str, Any]], bool, Optional[str]]:
    endpoint = "search" if query else "trending"
    media_kind = "stickers" if kind == "stickers" else "gifs"
    offset = max(0, (page - 1) * limit)
    params = {
        "api_key": api_key,
        "limit": str(limit),
        "offset": str(offset),
        "rating": "pg-13",
    }
    if query:
        params["q"] = query
        params["lang"] = "es"
    url = f"https://api.giphy.com/v1/{media_kind}/{endpoint}"
    try:
        async with session.get(url, params=params) as resp:
            data = await resp.json(content_type=None)
            if resp.status != 200:
                msg = (data.get("meta", {}).get("msg") if isinstance(data, dict) else None) or f"HTTP {resp.status}"
                return [], False, f"GIPHY: {msg}"
            raw_items = data.get("data") or []
            out = []
            for it in raw_items:
                imgs = it.get("images") or {}
                prev_obj = (
                    imgs.get("fixed_width_downsampled")
                    or imgs.get("fixed_width_small")
                    or imgs.get("fixed_width")
                    or imgs.get("original")
                    or {}
                )
                full_obj = (
                    imgs.get("downsized_medium")
                    or imgs.get("fixed_height")
                    or imgs.get("original")
                    or prev_obj
                )
                prev_url = prev_obj.get("webp") or prev_obj.get("url") or full_obj.get("url")
                full_url = full_obj.get("url") or full_obj.get("webp") or prev_url
                if not full_url:
                    continue
                try:
                    w = int(full_obj.get("width") or prev_obj.get("width") or 320)
                    h = int(full_obj.get("height") or prev_obj.get("height") or 240)
                except Exception:
                    w, h = 320, 240
                out.append(
                    {
                        "id": f"giphy:{it.get('id', secrets.token_hex(4))}",
                        "provider": "giphy",
                        "title": (it.get("title") or "GIF de GIPHY").strip(),
                        "previewUrl": prev_url,
                        "url": full_url,
                        "width": w,
                        "height": h,
                    }
                )
            pag = data.get("pagination") or {}
            total = int(pag.get("total_count") or 0)
            has_more = (offset + len(out)) < total if total else len(out) >= limit
            return out, has_more, None
    except Exception as exc:
        return [], False, f"GIPHY: {exc}"


async def _fetch_klipy(
    session: aiohttp.ClientSession,
    api_key: str,
    query: str,
    kind: str,
    page: int,
    limit: int,
    customer_id: str,
) -> tuple[list[Dict[str, Any]], bool, Optional[str]]:
    endpoint = "search" if query else "trending"
    media_kind = "stickers" if kind == "stickers" else "gifs"
    per_page = max(8, min(50, limit))
    params = {
        "page": str(max(1, page)),
        "per_page": str(per_page),
        "customer_id": customer_id,
        "content_filter": "medium",
        "format_filter": "gif,webp",
    }
    if query:
        params["q"] = query
    url = f"https://api.klipy.com/api/v1/{quote(api_key, safe='')}/{media_kind}/{endpoint}"
    try:
        async with session.get(url, params=params) as resp:
            data = await resp.json(content_type=None)
            if resp.status != 200:
                msg = (data.get("message") or data.get("error") if isinstance(data, dict) else None) or f"HTTP {resp.status}"
                return [], False, f"KLIPY: {msg}"
            inner = data.get("data") if isinstance(data, dict) else {}
            if isinstance(inner, dict):
                raw_items = inner.get("data") or []
                has_next = bool(inner.get("has_next"))
            elif isinstance(inner, list):
                raw_items = inner
                has_next = len(raw_items) >= per_page
            else:
                raw_items = []
                has_next = False
            out = []
            for it in raw_items:
                fobj = it.get("file") or it.get("files") or {}
                sm = fobj.get("sm") or fobj.get("xs") or fobj.get("md") or fobj.get("hd") or {}
                md = fobj.get("md") or fobj.get("hd") or fobj.get("sm") or {}
                hd = fobj.get("hd") or md or sm
                prev_node = sm.get("webp") or sm.get("gif") or md.get("webp") or md.get("gif") or {}
                full_node = md.get("gif") or hd.get("gif") or md.get("webp") or hd.get("webp") or prev_node
                prev_url = prev_node.get("url") if isinstance(prev_node, dict) else None
                full_url = full_node.get("url") if isinstance(full_node, dict) else None
                if not full_url and prev_url:
                    full_url = prev_url
                if not full_url:
                    continue
                try:
                    w = int((full_node.get("width") if isinstance(full_node, dict) else 0) or 320)
                    h = int((full_node.get("height") if isinstance(full_node, dict) else 0) or 240)
                except Exception:
                    w, h = 320, 240
                out.append(
                    {
                        "id": f"klipy:{it.get('id') or it.get('slug') or secrets.token_hex(4)}",
                        "provider": "klipy",
                        "title": (it.get("title") or "GIF de KLIPY").strip(),
                        "previewUrl": prev_url or full_url,
                        "url": full_url,
                        "width": w,
                        "height": h,
                    }
                )
            return out, has_next, None
    except Exception as exc:
        return [], False, f"KLIPY: {exc}"


async def api_gifs_status(request: web.Request) -> web.Response:
    user = get_current_user(request)
    if not user:
        return web.json_response({"error": "No autenticado."}, status=401)
    return web.json_response(
        {
            "giphyConfigured": bool((os.environ.get("GIPHY_API_KEY") or "").strip()),
            "klipyConfigured": bool((os.environ.get("KLIPY_API_KEY") or "").strip()),
        }
    )


async def api_gifs_search(request: web.Request) -> web.Response:
    user = get_current_user(request)
    if not user:
        return web.json_response({"error": "No autenticado."}, status=401)

    q = (request.query.get("q") or "").strip()[:120]
    provider = (request.query.get("provider") or "all").strip().lower()
    if provider not in ("all", "giphy", "klipy"):
        provider = "all"
    kind = (request.query.get("kind") or "gifs").strip().lower()
    if kind not in ("gifs", "stickers"):
        kind = "gifs"
    try:
        page = max(1, min(50, int(request.query.get("page") or "1")))
    except ValueError:
        page = 1
    try:
        limit = max(8, min(36, int(request.query.get("limit") or "20")))
    except ValueError:
        limit = 20

    giphy_key = (request.headers.get("X-Giphy-Key") or os.environ.get("GIPHY_API_KEY") or "").strip()
    klipy_key = (request.headers.get("X-Klipy-Key") or os.environ.get("KLIPY_API_KEY") or "").strip()
    want_giphy = provider in ("all", "giphy") and bool(giphy_key)
    want_klipy = provider in ("all", "klipy") and bool(klipy_key)

    if not want_giphy and not want_klipy:
        curated = _curated_gif_items(q)
        return web.json_response(
            {
                "items": curated if page == 1 else [],
                "mode": "curated",
                "hasMore": False,
                "giphyReady": bool(giphy_key),
                "klipyReady": bool(klipy_key),
                "warnings": [],
            }
        )

    timeout = aiohttp.ClientTimeout(total=10)
    customer_id = f"ihgl_u{user['id']}"
    sub_limit = max(8, limit // 2) if (want_giphy and want_klipy) else limit

    async with aiohttp.ClientSession(timeout=timeout, headers={"User-Agent": "ihavegotlove/2.5"}) as session:
        tasks = []
        labels = []
        if want_klipy:
            tasks.append(_fetch_klipy(session, klipy_key, q, kind, page, sub_limit, customer_id))
            labels.append("klipy")
        if want_giphy:
            tasks.append(_fetch_giphy(session, giphy_key, q, kind, page, sub_limit))
            labels.append("giphy")
        results = await asyncio.gather(*tasks)

    buckets: list[list[Dict[str, Any]]] = []
    warnings: list[str] = []
    has_more = False
    for (items, more, err) in results:
        if err:
            warnings.append(err)
        if items:
            buckets.append(items)
        if more:
            has_more = True

    # Interleave KLIPY & GIPHY items smoothly when both are active
    merged: list[Dict[str, Any]] = []
    if len(buckets) == 2:
        max_len = max(len(buckets[0]), len(buckets[1]))
        for i in range(max_len):
            if i < len(buckets[0]):
                merged.append(buckets[0][i])
            if i < len(buckets[1]):
                merged.append(buckets[1][i])
    elif len(buckets) == 1:
        merged = buckets[0]

    return web.json_response(
        {
            "items": merged,
            "mode": "live",
            "hasMore": has_more,
            "giphyReady": bool(giphy_key),
            "klipyReady": bool(klipy_key),
            "warnings": warnings,
        }
    )


_ALLOWED_GIF_HOSTS = {
    "giphy.com",
    "www.giphy.com",
    "gph.is",
    "i.giphy.com",
    "media.giphy.com",
    "media0.giphy.com",
    "media1.giphy.com",
    "media2.giphy.com",
    "media3.giphy.com",
    "media4.giphy.com",
    "klipy.com",
    "www.klipy.com",
    "static.klipy.com",
    "assets.klipy.com",
    "media.klipy.com",
    "cdn.klipy.com",
    "tenor.com",
    "media.tenor.com",
    "c.tenor.com",
}


async def api_gifs_resolve(request: web.Request) -> web.Response:
    user = get_current_user(request)
    if not user:
        return web.json_response({"error": "No autenticado."}, status=401)
    try:
        body = await request.json()
    except Exception:
        return web.json_response({"error": "JSON inválido."}, status=400)

    raw_url = (body.get("url") or "").strip()
    if not raw_url:
        return web.json_response({"error": "Pega un link de GIPHY, KLIPY o un archivo .gif."}, status=400)

    parsed = urlparse(raw_url)
    if parsed.scheme not in ("https", "http") or not parsed.netloc:
        return web.json_response({"error": "El enlace debe empezar por https://"}, status=400)

    host = (parsed.hostname or "").lower()
    path_lower = (parsed.path or "").lower()

    # 1. Direct media image URL (.gif / .webp / .png / .jpg) from any HTTPS host
    if any(path_lower.endswith(ext) for ext in (".gif", ".webp", ".png", ".jpg", ".jpeg", ".avif")):
        provider = "klipy" if "klipy" in host else ("giphy" if "giphy" in host else "url")
        return web.json_response(
            {
                "url": raw_url,
                "previewUrl": raw_url,
                "title": "GIF enlazado",
                "provider": provider,
            }
        )

    # 2. GIPHY page URL -> extract ID or use official GIPHY oEmbed
    if host in ("giphy.com", "www.giphy.com", "gph.is"):
        timeout = aiohttp.ClientTimeout(total=8)
        async with aiohttp.ClientSession(timeout=timeout, headers={"User-Agent": "ihavegotlove/2.5"}) as session:
            try:
                async with session.get(
                    "https://giphy.com/services/oembed", params={"url": raw_url}
                ) as resp:
                    if resp.status == 200:
                        oe = await resp.json(content_type=None)
                        gif_url = oe.get("url") or oe.get("image")
                        if gif_url:
                            return web.json_response(
                                {
                                    "url": gif_url,
                                    "previewUrl": gif_url,
                                    "title": oe.get("title") or "GIF de GIPHY",
                                    "provider": "giphy",
                                }
                            )
            except Exception:
                pass
        # Fallback regex for /gifs/slug-<ID> or /stickers/slug-<ID> or /embed/<ID>
        m = re.search(r"(?:gifs|stickers|media|embed)/(?:[a-zA-Z0-9-]+-)?([a-zA-Z0-9]+)(?:[/?#]|$)", parsed.path)
        if m:
            gid = m.group(1)
            return web.json_response(
                {
                    "url": f"https://media.giphy.com/media/{gid}/giphy.gif",
                    "previewUrl": f"https://media.giphy.com/media/{gid}/200w.gif",
                    "title": "GIF de GIPHY",
                    "provider": "giphy",
                }
            )
        return web.json_response({"error": "No se pudo leer ese link de GIPHY. Copia el enlace directo del GIF."}, status=400)

    # 3. KLIPY page URL -> read OpenGraph og:image metadata safely
    if host in ("klipy.com", "www.klipy.com"):
        timeout = aiohttp.ClientTimeout(total=8)
        async with aiohttp.ClientSession(timeout=timeout, headers={"User-Agent": "ihavegotlove/2.5"}) as session:
            try:
                async with session.get(raw_url) as resp:
                    if resp.status == 200:
                        html_txt = (await resp.text(errors="ignore"))[:120000]
                        og_m = re.search(
                            r'<meta[^>]+(?:property|name)=["\'](?:og:image|twitter:image)["\'][^>]+content=["\'](https://[^"\']+)["\']',
                            html_txt,
                            re.IGNORECASE,
                        )
                        if not og_m:
                            og_m = re.search(
                                r'<meta[^>]+content=["\'](https://[^"\']+\.(?:gif|webp)[^"\']*)["\']',
                                html_txt,
                                re.IGNORECASE,
                            )
                        if og_m:
                            img_url = og_m.group(1)
                            return web.json_response(
                                {
                                    "url": img_url,
                                    "previewUrl": img_url,
                                    "title": "GIF de KLIPY",
                                    "provider": "klipy",
                                }
                            )
            except Exception:
                pass
        return web.json_response(
            {"error": "No se pudo extraer el GIF de esa página de KLIPY. Haz clic derecho → 'Copiar dirección de imagen' o conecta tu API Key de KLIPY."},
            status=400,
        )

    if host not in _ALLOWED_GIF_HOSTS:
        return web.json_response(
            {"error": "Pega un link directo (.gif / .webp) o un enlace de GIPHY o KLIPY."},
            status=400,
        )

    return web.json_response(
        {"url": raw_url, "previewUrl": raw_url, "title": "GIF", "provider": "url"}
    )


APP_VERSION = "v2.6.0"

async def api_health(request: web.Request) -> web.Response:
    return web.json_response(
        {
            "status": "ok",
            "app": "ihavegotlove",
            "version": APP_VERSION,
            "datastore": "postgresql" if USE_POSTGRES else "sqlite",
            "encryption": "fernet-aes-hmac",
        }
    )


async def serve_robots(request: web.Request) -> web.Response:
    return web.Response(text="User-agent: *\nDisallow: /\n", content_type="text/plain")


@web.middleware
async def security_headers_middleware(request: web.Request, handler):
    try:
        resp = await handler(request)
    except web.HTTPException as exc:
        resp = exc
    except Exception as exc:
        import traceback
        traceback.print_exc()
        if request.path.startswith("/api/"):
            resp = web.json_response(
                {"error": f"Error interno ({type(exc).__name__}): {exc}"},
                status=500,
            )
        else:
            raise
    resp.headers.setdefault("X-Content-Type-Options", "nosniff")
    resp.headers.setdefault("X-Frame-Options", "SAMEORIGIN")
    resp.headers.setdefault("Referrer-Policy", "no-referrer")
    resp.headers.setdefault("X-Robots-Tag", "noindex, nofollow, noarchive")
    resp.headers.setdefault("Permissions-Policy", "camera=(), geolocation=()")
    if request.path.startswith("/api/"):
        resp.headers.setdefault("Cache-Control", "private, no-store")
    elif request.path.startswith("/static/") or request.path == "/" or request.path.startswith(("/studio/", "/c/")):
        resp.headers["Cache-Control"] = "no-store, no-cache, must-revalidate, max-age=0"
        resp.headers["Pragma"] = "no-cache"
    return resp


# ---------------------------------------------------------------------------
# Frontend SPA Serving
# ---------------------------------------------------------------------------

async def serve_index(request: web.Request) -> web.FileResponse:
    return web.FileResponse(STATIC_DIR / "index.html")


def create_app() -> web.Application:
    init_crypto(DATA_DIR)
    init_db()
    app = web.Application(
        client_max_size=MAX_UPLOAD_BYTES + 2 * 1024 * 1024,
        middlewares=[security_headers_middleware],
    )

    # Auth
    app.router.add_post("/api/auth/register", api_register)
    app.router.add_post("/api/auth/login", api_login)
    app.router.add_post("/api/auth/logout", api_logout)
    app.router.add_get("/api/auth/me", api_me)

    # Calendars & Days
    app.router.add_get("/api/calendars", api_list_calendars)
    app.router.add_post("/api/calendars", api_create_calendar)
    app.router.add_get("/api/calendars/{id}", api_get_calendar)
    app.router.add_put("/api/calendars/{id}", api_update_calendar)
    app.router.add_put("/api/calendars/{id}/sync", api_sync_calendar)
    app.router.add_delete("/api/calendars/{id}", api_delete_calendar)
    app.router.add_post("/api/calendars/{id}/reset-progress", api_reset_calendar_progress)
    app.router.add_put("/api/calendars/{id}/days/{day_number}", api_update_day)

    # Media
    app.router.add_post("/api/media/upload", api_upload_media)
    app.router.add_get("/api/media", api_list_media)
    app.router.add_delete("/api/media/{id}", api_delete_media)
    app.router.add_get("/uploads/{filename}", serve_upload)

    # GIPHY & KLIPY GIFs / Stickers
    app.router.add_get("/api/gifs/status", api_gifs_status)
    app.router.add_get("/api/gifs/search", api_gifs_search)
    app.router.add_post("/api/gifs/resolve", api_gifs_resolve)

    # Public / Recipient view
    app.router.add_get("/api/public/{slug}", api_public_calendar)
    app.router.add_post("/api/public/{slug}/days/{day_number}/open", api_public_open_day)
    app.router.add_post("/api/public/{slug}/days/{day_number}/react", api_public_react_day)
    app.router.add_post("/api/public/{slug}/days/{day_number}/redeem", api_public_redeem_coupon)
    app.router.add_post("/api/public/{slug}/days/{day_number}/interact", api_public_interact_day)

    # Healthcheck & Privacy robots.txt
    app.router.add_get("/health", api_health)
    app.router.add_get("/robots.txt", serve_robots)

    # Static assets & SPA fallback
    app.router.add_static("/static", STATIC_DIR, show_index=False)
    app.router.add_get("/", serve_index)
    app.router.add_get("/c/{slug}", serve_index)
    app.router.add_get("/studio/{id}", serve_index)

    return app


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "8080"))
    host = os.environ.get("HOST", "0.0.0.0")
    print(f"✨ ihavegotlove corriendo en http://localhost:{port}")
    web.run_app(create_app(), host=host, port=port)
