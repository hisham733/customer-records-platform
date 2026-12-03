#!/usr/bin/env python3
"""Measure customer list/search latency against a running stack at 8,000 customers.

Reads ACCEPTANCE_BASE_URL, ACCEPTANCE_CA_FILE and the acceptance administrator credentials.
Writes a text report when --output is given and exits non-zero when a search p95 is over 1 second.
"""

from __future__ import annotations

import argparse
import json
import os
import platform
import ssl
import statistics
import sys
import time
import urllib.error
import urllib.request
from http import cookiejar
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
TARGET_MS = 1000.0


def env(name: str, default: str = "") -> str:
    return os.getenv(name, default)


def base_url() -> str:
    return env("ACCEPTANCE_BASE_URL", "https://localhost").rstrip("/")


def ssl_context() -> ssl.SSLContext:
    cafile = env("ACCEPTANCE_CA_FILE")
    if cafile:
        return ssl.create_default_context(cafile=cafile)
    return ssl.create_default_context()


def build_opener() -> urllib.request.OpenerDirector:
    handlers: list[urllib.request.BaseHandler] = [
        urllib.request.HTTPCookieProcessor(cookiejar.CookieJar())
    ]
    if base_url().startswith("https://"):
        handlers.append(urllib.request.HTTPSHandler(context=ssl_context()))
    return urllib.request.build_opener(*handlers)


def post_json(opener: urllib.request.OpenerDirector, path: str, body: dict) -> tuple[int, dict]:
    request = urllib.request.Request(
        f"{base_url()}{path}",
        data=json.dumps(body).encode("utf-8"),
        method="POST",
        headers={"Content-Type": "application/json", "Accept": "application/json"},
    )
    try:
        with opener.open(request, timeout=30) as response:
            return response.status, json.loads(response.read() or b"null")
    except urllib.error.HTTPError as exc:
        return exc.code, json.loads(exc.read() or b"null")


def get_json(opener: urllib.request.OpenerDirector, path: str) -> tuple[int, dict, float]:
    request = urllib.request.Request(f"{base_url()}{path}", headers={"Accept": "application/json"})
    started = time.perf_counter()
    try:
        with opener.open(request, timeout=30) as response:
            body = json.loads(response.read() or b"null")
            return response.status, body, time.perf_counter() - started
    except urllib.error.HTTPError as exc:
        return exc.code, json.loads(exc.read() or b"null"), time.perf_counter() - started


def login(opener: urllib.request.OpenerDirector) -> str:
    username = env("ACCEPTANCE_ADMIN_USERNAME", env("INITIAL_ADMIN_USERNAME", "admin"))
    password = env("ACCEPTANCE_ADMIN_PASSWORD", env("INITIAL_ADMIN_PASSWORD"))
    new_password = env("ACCEPTANCE_ADMIN_NEW_PASSWORD", f"{password}-changed" if password else "")
    if not password:
        raise SystemExit("Set ACCEPTANCE_ADMIN_PASSWORD or INITIAL_ADMIN_PASSWORD")

    status, body = post_json(
        opener, "/api/auth/login", {"username": username, "password": password}
    )
    used = password
    if status == 401 and new_password:
        status, body = post_json(
            opener, "/api/auth/login", {"username": username, "password": new_password}
        )
        used = new_password
    if status != 200:
        raise SystemExit(f"login failed: {status} {body}")

    if body.get("user", {}).get("must_change_password"):
        if not new_password:
            raise SystemExit("administrator must change password but no new password is configured")
        changed = urllib.request.Request(
            f"{base_url()}/api/auth/change-password",
            data=json.dumps(
                {"current_password": used, "new_password": new_password}
            ).encode("utf-8"),
            method="POST",
            headers={"Content-Type": "application/json"},
        )
        with opener.open(changed, timeout=30) as response:
            response.read()
    return username


def measure(opener: urllib.request.OpenerDirector, path: str, iterations: int) -> list[float]:
    get_json(opener, path)
    samples: list[float] = []
    for _ in range(iterations):
        status, body, elapsed = get_json(opener, path)
        if status != 200:
            raise SystemExit(f"{path} returned {status}: {body}")
        samples.append(elapsed)
    return samples


def summarize(samples: list[float]) -> tuple[float, float, float]:
    ordered = sorted(samples)
    count = len(ordered)
    p50 = statistics.median(ordered)
    index = max(0, min(count - 1, round(0.95 * (count - 1))))
    p95 = ordered[index]
    return p50 * 1000, p95 * 1000, max(ordered) * 1000


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--iterations", type=int, default=15)
    parser.add_argument("--output", default="")
    args = parser.parse_args(argv)

    opener = build_opener()
    username = login(opener)

    status, first_page, _ = get_json(opener, "/api/customers?page=1&page_size=50")
    if status != 200:
        raise SystemExit(f"first page returned {status}: {first_page}")
    total = int(first_page.get("total", 0))
    if total < 8000:
        raise SystemExit(f"expected at least 8,000 customers, found {total}")
    customer_id = first_page["items"][0]["id"]

    cases = [
        ("first page (no query)", "/api/customers?page=1&page_size=50"),
        ("search house 900123", "/api/customers?q=900123&page=1&page_size=50"),
        ("search name Scale Owner", "/api/customers?q=Scale%20Owner&page=1&page_size=50"),
        ("search notes synthetic", "/api/customers?q=synthetic&page=1&page_size=50"),
        ("deep page 160", "/api/customers?page=160&page_size=50"),
        ("customer detail", f"/api/customers/{customer_id}"),
    ]

    rows: list[tuple[str, int, float, float, float]] = []
    for label, path in cases:
        samples = measure(opener, path, args.iterations)
        p50, p95, worst = summarize(samples)
        rows.append((label, len(samples), p50, p95, worst))

    failed = [
        row
        for row in rows
        if row[0].startswith(("first page", "search")) and row[3] >= TARGET_MS
    ]
    generated = time.strftime("%Y-%m-%d %H:%M:%S %z")

    lines = [
        "Performance check: Customer Records Platform",
        "",
        f"Generated: {generated}",
        f"Host: {platform.node()} ({platform.platform()})",
        f"Python: {platform.python_version()}",
        f"Base URL: {base_url()}",
        f"Administrator: {username}",
        f"Customers in system: {total}",
        f"Iterations per case: {args.iterations}",
        "",
        f"{'Case':<28} {'n':>4} {'p50 ms':>9} {'p95 ms':>9} {'max ms':>9}  result",
        "-" * 72,
    ]
    for label, count, p50, p95, worst in rows:
        applies = label.startswith(("first page", "search"))
        result = "pass" if (not applies or p95 < TARGET_MS) else "FAIL"
        lines.append(f"{label:<28} {count:>4} {p50:>9.1f} {p95:>9.1f} {worst:>9.1f}  {result}")
    lines += [
        "",
        f"Target (SC-012): 95% of first-page searches under {TARGET_MS:.0f} ms.",
        "Scope: list and search API latency; browser render time is measured separately.",
        "Environment: local rehearsal host. Repeat on the reference server for handover evidence.",
        "",
        "Result: " + ("PASS" if not failed else "FAIL"),
    ]
    report = "\n".join(lines)

    print(report)
    if args.output:
        output = Path(args.output)
        output.parent.mkdir(parents=True, exist_ok=True)
        output.write_text(report + "\n", encoding="utf-8")
        print(f"\nWritten to {output}")

    return 0 if not failed else 1


if __name__ == "__main__":
    sys.exit(main())
