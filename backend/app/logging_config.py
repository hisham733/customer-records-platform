from __future__ import annotations

import json
import logging
import re
import sys
from datetime import UTC, datetime
from typing import Any

_PUBLIC_TOKEN = re.compile(r"/f/[A-Za-z0-9_-]{10,}")
_CUSTOMER_QUERY = re.compile(r"(/api/customers(?:/[^?\s\"]*)?)\?[^\s\"]+")


class SensitiveLogFilter(logging.Filter):
    """Redact public attachment tokens from any log record before formatting."""

    def filter(self, record: logging.LogRecord) -> bool:
        message = record.getMessage()
        redacted = _PUBLIC_TOKEN.sub("/f/[redacted]", message)
        redacted = _CUSTOMER_QUERY.sub(r"\1?[redacted]", redacted)
        if redacted != message:
            record.msg = redacted
            record.args = ()
        return True


class JsonFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        payload: dict[str, Any] = {
            "timestamp": datetime.now(UTC).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
        }
        for key in ("event", "part", "area", "path", "duration_ms", "status_code"):
            if hasattr(record, key):
                payload[key] = getattr(record, key)
        if record.exc_info:
            payload["exception"] = self.formatException(record.exc_info)
        return json.dumps(payload, ensure_ascii=False)


def configure_logging(level: str = "INFO") -> None:
    handler = logging.StreamHandler(sys.stdout)
    handler.setFormatter(JsonFormatter())
    handler.addFilter(SensitiveLogFilter())

    root = logging.getLogger()
    root.handlers.clear()
    root.addHandler(handler)
    root.setLevel(level.upper())

    access_logger = logging.getLogger("uvicorn.access")
    access_logger.handlers.clear()
    access_logger.propagate = True
    access_logger.addFilter(SensitiveLogFilter())


def log_event(logger: logging.Logger, message: str, *, event: str, **fields: Any) -> None:
    logger.info(message, extra={"event": event, **fields})
