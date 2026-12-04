"""Авторизация: хеширование паролей (scrypt), сессии в БД, CSRF, ограничение частоты запросов."""
import base64
import hashlib
import hmac
import secrets
import threading
import time
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session

from .config import get_settings
from .models import AuthSession, User

SESSION_COOKIE = "nexus_session"
CSRF_HEADER = "x-csrf-token"
_N, _R, _P = 2**14, 8, 1


PBKDF2_ITERS = 120_000  # запасной алгоритм для браузера (там нет scrypt)


def _pbkdf2_sha256(password: bytes, salt: bytes, iters: int) -> bytes:
    """PBKDF2-HMAC-SHA256 (RFC 8018), 32 байта. Через OpenSSL, если есть; иначе на чистом Python."""
    if hasattr(hashlib, "pbkdf2_hmac"):
        return hashlib.pbkdf2_hmac("sha256", password, salt, iters, 32)
    if len(password) > 64:
        password = hashlib.sha256(password).digest()
    key = password.ljust(64, b"\0")
    inner, outer = hashlib.sha256(bytes(b ^ 0x36 for b in key)), hashlib.sha256(bytes(b ^ 0x5C for b in key))

    def prf(msg: bytes) -> bytes:
        i, o = inner.copy(), outer.copy()
        i.update(msg)
        o.update(i.digest())
        return o.digest()

    u = prf(salt + b"\x00\x00\x00\x01")
    acc = int.from_bytes(u, "big")
    for _ in range(iters - 1):
        u = prf(u)
        acc ^= int.from_bytes(u, "big")
    return acc.to_bytes(32, "big")


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    if hasattr(hashlib, "scrypt"):
        dk = hashlib.scrypt(password.encode(), salt=salt, n=_N, r=_R, p=_P, dklen=32)
        return "scrypt$" + base64.b64encode(salt).decode() + "$" + base64.b64encode(dk).decode()
    dk = _pbkdf2_sha256(password.encode(), salt, PBKDF2_ITERS)
    return f"pbkdf2_sha256${PBKDF2_ITERS}$" + base64.b64encode(salt).decode() + "$" + base64.b64encode(dk).decode()


def verify_password(password: str, stored: str) -> bool:
    """Понимает оба формата: хеш с iPad проверяется на компьютере и наоборот (если там есть scrypt)."""
    try:
        parts = stored.split("$")
        if parts[0] == "pbkdf2_sha256":
            iters, salt, expected = int(parts[1]), base64.b64decode(parts[2]), base64.b64decode(parts[3])
            return hmac.compare_digest(_pbkdf2_sha256(password.encode(), salt, iters), expected)
        _, salt_b64, dk_b64 = parts
        salt, expected = base64.b64decode(salt_b64), base64.b64decode(dk_b64)
    except (ValueError, IndexError):
        return False
    if not hasattr(hashlib, "scrypt"):
        return False  # пароль создан на компьютере (scrypt): на iPad его не проверить — нужен сброс пароля
    dk = hashlib.scrypt(password.encode(), salt=salt, n=_N, r=_R, p=_P, dklen=32)
    return hmac.compare_digest(dk, expected)


def validate_password_strength(password: str) -> str | None:
    if len(password) < 10:
        return "Пароль должен быть не короче 10 символов"
    if password.isdigit() or password.isalpha():
        return "Пароль должен содержать и буквы, и цифры"
    return None


def _hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def create_session(db: Session, user: User, ip: str | None, ua: str | None) -> tuple[str, AuthSession]:
    token = secrets.token_urlsafe(32)
    s = AuthSession(
        user_id=user.id,
        token_hash=_hash_token(token),
        csrf_token=secrets.token_urlsafe(24),
        expires_at=datetime.now(timezone.utc) + timedelta(hours=get_settings().session_hours),
        ip=ip,
        user_agent=(ua or "")[:300],
    )
    db.add(s)
    db.flush()
    return token, s


def resolve_session(db: Session, token: str | None) -> AuthSession | None:
    if not token:
        return None
    s = db.query(AuthSession).filter_by(token_hash=_hash_token(token), revoked=False).first()
    if s is None:
        return None
    exp = s.expires_at if s.expires_at.tzinfo else s.expires_at.replace(tzinfo=timezone.utc)
    if exp < datetime.now(timezone.utc):
        return None
    return s


class RateLimiter:
    """Скользящее окно в памяти процесса. Для одного владельца этого достаточно."""

    def __init__(self) -> None:
        self._hits: dict[str, deque] = defaultdict(deque)
        self._lock = threading.Lock()

    def allow(self, key: str, limit: int, window_s: float) -> bool:
        now = time.monotonic()
        with self._lock:
            q = self._hits[key]
            while q and now - q[0] > window_s:
                q.popleft()
            if len(q) >= limit:
                return False
            q.append(now)
            return True

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


limiter = RateLimiter()
