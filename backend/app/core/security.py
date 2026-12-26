import hmac
import time
from collections import defaultdict, deque
from threading import Lock
from typing import Deque, Dict

from fastapi import Header, HTTPException, Request, status

from app.core.config import get_settings

try:
    from firebase_admin import auth as firebase_auth  # type: ignore

    FIREBASE_AUTH_AVAILABLE = True
except ImportError:
    firebase_auth = None  # type: ignore
    FIREBASE_AUTH_AVAILABLE = False


class SlidingWindowRateLimiter:
    """Thread-safe in-memory sliding-window rate limiter per client IP."""

    def __init__(self) -> None:
        self._hits: Dict[str, Deque[float]] = defaultdict(deque)
        self._lock = Lock()

    def check(self, key: str, limit_per_min: int) -> None:
        now = time.monotonic()
        cutoff = now - 60.0
        with self._lock:
            q = self._hits[key]
            while q and q[0] < cutoff:
                q.popleft()
            if len(q) >= limit_per_min:
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Rate limit exceeded. Try again shortly.",
                )
            q.append(now)

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


rate_limiter = SlidingWindowRateLimiter()


async def enforce_rate_limit(request: Request) -> None:
    settings = get_settings()
    client_ip = request.client.host if request.client else "unknown"
    rate_limiter.check(client_ip, settings.safelink_rate_limit_per_min)


async def verify_device_key(
    x_device_key: str | None = Header(default=None, alias="X-Device-Key"),
) -> str:
    """Verify gateway/device API key using constant-time comparison."""
    settings = get_settings()
    if not x_device_key:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing X-Device-Key header.",
        )
    for allowed in settings.allowed_device_keys:
        if hmac.compare_digest(x_device_key, allowed):
            return x_device_key
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Invalid device credentials.",
    )


def _verify_firebase_bearer(authorization: str | None) -> str | None:
    if not authorization or not authorization.lower().startswith("bearer "):
        return None
    token = authorization.split(" ", 1)[1].strip()
    if not token or not FIREBASE_AUTH_AVAILABLE:
        return None
    try:
        decoded = firebase_auth.verify_id_token(token)
        uid = decoded.get("uid") or decoded.get("email")
        return f"firebase:{uid}" if uid else None
    except Exception:
        return None


async def verify_operator_key(
    x_operator_key: str | None = Header(default=None, alias="X-Operator-Key"),
    authorization: str | None = Header(default=None, alias="Authorization"),
) -> str:
    """Authenticate operators on sensitive read/write endpoints.

    Supports either:
      - Firebase ID token via `Authorization: Bearer <token>`
      - Server-side `X-Operator-Key` header (never bundled in frontend builds)
    Enforced unconditionally when SAFELINK_ENV=production or
    SAFELINK_REQUIRE_OPERATOR_AUTH=true.
    """
    settings = get_settings()
    if not settings.operator_auth_required:
        return "operator-dev"

    fb_user = _verify_firebase_bearer(authorization)
    if fb_user:
        return fb_user

    if x_operator_key and hmac.compare_digest(
        x_operator_key, settings.safelink_operator_api_key
    ):
        return "operator-authenticated"

    if not x_operator_key and not authorization:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Operator authentication required (X-Operator-Key or Bearer token).",
        )
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Invalid operator credentials.",
    )
