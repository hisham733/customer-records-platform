from __future__ import annotations

from urllib.parse import urlparse

from fastapi import Request
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware

from ..config import get_settings

UNSAFE_METHODS = {"POST", "PUT", "PATCH", "DELETE"}


class CsrfOriginMiddleware(BaseHTTPMiddleware):
    """Reject unsafe requests whose browser origin does not match this site.

    Requests without an Origin/Referer header are allowed: they come from non-browser
    clients (the CLI runbook, container health checks, tests). Browsers send Origin on unsafe
    cross-site requests, which is the case this check defends against.
    """

    async def dispatch(self, request: Request, call_next):
        if request.method.upper() not in UNSAFE_METHODS:
            return await call_next(request)

        source = request.headers.get("origin") or request.headers.get("referer")
        if not source:
            return await call_next(request)

        settings = get_settings()
        hostname = urlparse(source).hostname
        allowed = {request.url.hostname, settings.site_address, settings.site_ip}
        allowed.discard(None)
        if hostname not in allowed:
            return JSONResponse(
                status_code=403,
                content={
                    "detail": "Request origin does not match this site",
                    "code": "origin_mismatch",
                    "context": {},
                },
            )
        return await call_next(request)
