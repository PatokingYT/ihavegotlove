"""
Backward-compatible Encryption-at-Rest & Signed Token utilities for ihavegotlove.
Uses Fernet (AES-128-CBC + HMAC-SHA256) via `cryptography` so all sensitive
calendar settings, Canva days, reactions, and uploaded media blobs are encrypted
at rest, while seamlessly reading any older plaintext rows without data loss.
"""

import base64
import hashlib
import hmac
import os
import secrets
import time
from pathlib import Path
from typing import Optional

from cryptography.fernet import Fernet, InvalidToken

ENC_PREFIX = "enc:v1:"
BLOB_MAGIC = b"IHGL_ENC_V1:"

_fernet_instance: Optional[Fernet] = None
_raw_secret_bytes: Optional[bytes] = None


def init_crypto(data_dir: Path) -> None:
    """Initialize symmetric encryption key from ENCRYPTION_KEY env var or persistent key file."""
    global _fernet_instance, _raw_secret_bytes

    env_key = (os.environ.get("ENCRYPTION_KEY") or "").strip()
    if env_key:
        # Derive a valid 32-byte key from any user/Render-generated secret string
        digest = hashlib.sha256(env_key.encode("utf-8")).digest()
        _raw_secret_bytes = digest
        _fernet_instance = Fernet(base64.urlsafe_b64encode(digest))
        return

    # Local fallback: persist a random key inside data_dir/.secret.key
    key_file = data_dir / ".secret.key"
    data_dir.mkdir(parents=True, exist_ok=True)
    if key_file.is_file():
        stored = key_file.read_text(encoding="utf-8").strip()
        if stored:
            digest = hashlib.sha256(stored.encode("utf-8")).digest()
            _raw_secret_bytes = digest
            _fernet_instance = Fernet(base64.urlsafe_b64encode(digest))
            return

    generated = secrets.token_urlsafe(48)
    try:
        key_file.write_text(generated, encoding="utf-8")
    except OSError:
        pass
    digest = hashlib.sha256(generated.encode("utf-8")).digest()
    _raw_secret_bytes = digest
    _fernet_instance = Fernet(base64.urlsafe_b64encode(digest))


def encrypt_str(plaintext: Optional[str]) -> Optional[str]:
    if plaintext is None:
        return None
    if _fernet_instance is None:
        return plaintext
    if plaintext.startswith(ENC_PREFIX):
        return plaintext
    token = _fernet_instance.encrypt(plaintext.encode("utf-8")).decode("ascii")
    return f"{ENC_PREFIX}{token}"


def decrypt_str(value: Optional[str]) -> Optional[str]:
    """Decrypts `enc:v1:...` values; passes legacy plaintext through unchanged (zero data loss!)."""
    if value is None:
        return None
    if not isinstance(value, str) or not value.startswith(ENC_PREFIX):
        return value
    if _fernet_instance is None:
        return value
    raw = value[len(ENC_PREFIX):].encode("ascii")
    try:
        return _fernet_instance.decrypt(raw).decode("utf-8")
    except InvalidToken:
        # Graceful fallback if key rotated — avoid hard crash
        return value


def encrypt_bytes(data: Optional[bytes]) -> Optional[bytes]:
    if data is None:
        return None
    if _fernet_instance is None:
        return data
    if data.startswith(BLOB_MAGIC):
        return data
    return BLOB_MAGIC + _fernet_instance.encrypt(data)


def decrypt_bytes(data: Optional[bytes]) -> Optional[bytes]:
    if data is None:
        return None
    raw = bytes(data)
    if not raw.startswith(BLOB_MAGIC) or _fernet_instance is None:
        return raw
    try:
        return _fernet_instance.decrypt(raw[len(BLOB_MAGIC):])
    except InvalidToken:
        return raw


def sign_calendar_unlock_token(calendar_id: int, pin_code: str, ttl_seconds: int = 86400 * 7) -> str:
    """Create an HMAC-signed cookie value proving the client unlocked calendar_id with current pin_code."""
    exp = int(time.time()) + ttl_seconds
    pin_fp = hashlib.sha256(pin_code.encode("utf-8")).hexdigest()[:16]
    payload = f"{calendar_id}:{exp}:{pin_fp}"
    sig = hmac.new(_raw_secret_bytes or b"fallback", payload.encode("utf-8"), hashlib.sha256).hexdigest()[:32]
    return f"{payload}:{sig}"


def verify_calendar_unlock_token(token: Optional[str], calendar_id: int, pin_code: str) -> bool:
    if not token:
        return False
    parts = token.split(":")
    if len(parts) != 4:
        return False
    cid_s, exp_s, pin_fp, sig = parts
    try:
        if int(cid_s) != int(calendar_id):
            return False
        if int(exp_s) < int(time.time()):
            return False
    except ValueError:
        return False
    expected_fp = hashlib.sha256(pin_code.encode("utf-8")).hexdigest()[:16]
    if not hmac.compare_digest(pin_fp, expected_fp):
        return False
    payload = f"{cid_s}:{exp_s}:{pin_fp}"
    expected_sig = hmac.new(
        _raw_secret_bytes or b"fallback", payload.encode("utf-8"), hashlib.sha256
    ).hexdigest()[:32]
    return hmac.compare_digest(sig, expected_sig)
