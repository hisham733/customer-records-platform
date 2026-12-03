from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware

from .api import (
    attachments,
    audit,
    auth,
    backup,
    branding,
    customers,
    data_quality,
    excel,
    health,
    overview,
    public_files,
    status,
    users,
)
from .api import (
    settings as settings_api,
)
from .auth.csrf import CsrfOriginMiddleware
from .config import get_settings
from .logging_config import configure_logging, log_event
from .schemas.errors import AppError
from .services import backup_restore

logger = logging.getLogger("records.app")


RESTORE_OPEN_PATHS = {"/api/backup/restore/status", "/healthz", "/readyz"}


class RestoreGateMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        if backup_restore.is_restoring() and request.url.path not in RESTORE_OPEN_PATHS:
            return JSONResponse(
                status_code=503,
                content={
                    "detail": "الاستعادة قيد التنفيذ. أعد المحاولة بعد قليل.",
                    "code": "maintenance",
                    "context": {},
                },
            )
        return await call_next(request)


def create_app() -> FastAPI:
    settings = get_settings()
    configure_logging(settings.log_level)

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        log_event(logger, "application starting", event="startup", part="backend")
        try:
            from .services.import_jobs import mark_stale_jobs_failed

            marked = mark_stale_jobs_failed()
            if marked:
                logger.info(
                    "interrupted import jobs marked failed",
                    extra={"event": "import_jobs_interrupted", "duration_ms": marked},
                )
        except Exception:
            logger.exception("could not mark stale import jobs")
        yield
        log_event(logger, "application stopping", event="shutdown", part="backend")

    app = FastAPI(
        title="Customer Records Platform",
        version=settings.app_version,
        lifespan=lifespan,
    )
    app.add_middleware(CsrfOriginMiddleware)
    app.add_middleware(RestoreGateMiddleware)

    @app.exception_handler(AppError)
    async def app_error_handler(request: Request, exc: AppError) -> JSONResponse:
        return JSONResponse(status_code=exc.status_code, content=exc.as_dict())

    @app.exception_handler(RequestValidationError)
    async def validation_error_handler(
        request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        return JSONResponse(
            status_code=422,
            content={
                "detail": "Validation failed",
                "code": "validation_error",
                "context": {"errors": jsonable_encoder(exc.errors())},
            },
        )

    app.include_router(health.router)
    app.include_router(auth.router)
    app.include_router(branding.router)
    app.include_router(users.router)
    app.include_router(customers.router)
    app.include_router(attachments.router)
    app.include_router(excel.router)
    app.include_router(public_files.router)
    app.include_router(overview.router)
    app.include_router(status.router)
    app.include_router(settings_api.router)
    app.include_router(backup.router)
    app.include_router(data_quality.router)
    app.include_router(audit.router)
    return app


app = create_app()
