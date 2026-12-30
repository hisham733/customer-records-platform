from __future__ import annotations

import logging

from app.logging_config import SensitiveLogFilter


def _record(message: str, args: tuple) -> logging.LogRecord:
    return logging.LogRecord(
        name="uvicorn.access",
        level=logging.INFO,
        pathname=__file__,
        lineno=1,
        msg=message,
        args=args,
        exc_info=None,
    )


def test_public_tokens_are_redacted_from_access_logs():
    filt = SensitiveLogFilter()
    token = "A" * 43
    record = _record(
        '%s - "%s %s HTTP/%s" %d',
        ("127.0.0.1", "GET", f"/f/{token}", "1.1", 200),
    )
    assert filt.filter(record) is True
    rendered = record.getMessage()
    assert token not in rendered
    assert "/f/[redacted]" in rendered


def test_customer_search_queries_are_redacted_from_access_logs():
    filt = SensitiveLogFilter()
    record = _record(
        '%s - "%s %s HTTP/%s" %d',
        (
            "127.0.0.1",
            "GET",
            "/api/customers?name=Ali&phone=0123456789",
            "1.1",
            200,
        ),
    )
    filt.filter(record)
    rendered = record.getMessage()
    assert "Ali" not in rendered
    assert "0123456789" not in rendered
    assert "/api/customers?[redacted]" in rendered


def test_customer_table_query_is_redacted():
    filt = SensitiveLogFilter()
    record = _record(
        '%s - "%s %s HTTP/%s" %d',
        ("127.0.0.1", "GET", "/api/customers/table?house=41-1", "1.1", 200),
    )
    filt.filter(record)
    rendered = record.getMessage()
    assert "41-1" not in rendered
    assert "/api/customers/table?[redacted]" in rendered


def test_ordinary_paths_are_unchanged():
    filt = SensitiveLogFilter()
    record = _record('%s - "%s %s" %d', ("127.0.0.1", "GET", "/api/customers", 200))
    filt.filter(record)
    assert record.getMessage() == '127.0.0.1 - "GET /api/customers" 200'
