import hmac
import time
from collections import defaultdict, deque
from threading import Lock
from typing import Deque, Dict

from fastapi import Header, HTTPException, Request, status

from app.core.config import get_settings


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


async def verify_operator_key(
    x_operator_key: str | None = Header(default=None, alias="X-Operator-Key"),
) -> str:
    """Optional operator guard for dashboard administrative/acknowledge actions."""
    settings = get_settings()
    if not settings.safelink_require_operator_auth:
        return "operator-dev"
    if not x_operator_key or not hmac.compare_digest(
        x_operator_key, settings.safelink_operator_api_key
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Valid X-Operator-Key required for this action.",
        )
    return "operator-authenticated"
