from __future__ import annotations

from http import cookiejar
import json
import os
import shutil
import ssl
import subprocess
import time
import uuid
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
SERVICES = ("db", "backend", "frontend", "caddy")


def stack_enabled() -> bool:
    return os.getenv("ACCEPTANCE_STACK") == "1"


def require_stack() -> None:
    if not stack_enabled():
        pytest.skip("Set ACCEPTANCE_STACK=1 and start the stack to run acceptance tests")
    if shutil.which("docker") is None:
        pytest.skip("docker is not available")


def compose(*args: str, timeout: int = 900) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        ["docker", "compose", *args],
        cwd=REPO_ROOT,
        check=True,
        text=True,
        capture_output=True,
        timeout=timeout,
    )


def base_url() -> str:
    configured = os.getenv("ACCEPTANCE_BASE_URL")
    if configured:
        return configured.rstrip("/")
    site = os.getenv("SITE_ADDRESS", "records.office.lan")
    return f"https://{site}"


def ssl_context() -> ssl.SSLContext:
    ca_file = os.getenv("ACCEPTANCE_CA_FILE")
    if ca_file:
        return ssl.create_default_context(cafile=ca_file)
    return ssl.create_default_context()


def http(
    method: str,
    path: str,
    body: dict[str, Any] | None = None,
    context: ssl.SSLContext | None = None,
) -> tuple[int, Any]:
    data = None
    headers = {"Accept": "application/json"}
    if body is not None:
        data = json.dumps(body).encode("utf-8")
        headers["Content-Type"] = "application/json"
    request = urllib.request.Request(f"{base_url()}{path}", data=data, method=method, headers=headers)
    try:
        with urllib.request.urlopen(
            request, timeout=20, context=context if context is not None else ssl_context()
        ) as response:
            payload = response.read().decode("utf-8")
            return response.status, json.loads(payload) if payload else None
    except urllib.error.HTTPError as exc:
        payload = exc.read().decode("utf-8")
        return exc.code, json.loads(payload) if payload else None


def service_health(service: str) -> str:
    ids = compose("ps", "-q", service).stdout.strip().splitlines()
    if not ids:
        return "missing"
    result = subprocess.run(
        ["docker", "inspect", "-f", "{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}", ids[0]],
        text=True,
        capture_output=True,
    )
    if result.returncode != 0:
        return "missing"
    return result.stdout.strip()


def wait_healthy(timeout: int = 180) -> tuple[bool, float]:
    started = time.monotonic()
    deadline = started + timeout
    while time.monotonic() < deadline:
        if all(service_health(service) == "healthy" for service in SERVICES):
            return True, time.monotonic() - started
        time.sleep(5)
    return False, time.monotonic() - started


def data_root() -> Path:
    configured = os.getenv("DATA_ROOT")
    return Path(configured) if configured else REPO_ROOT / "data"


def unique_label(prefix: str) -> str:
    return f"{prefix}-{int(time.time() * 1000)}"


class ApiSession:
    """Cookie-aware HTTP session for the authenticated acceptance flows."""

    def __init__(self, context: ssl.SSLContext | None = None) -> None:
        self.jar = cookiejar.CookieJar()
        handlers = [urllib.request.HTTPCookieProcessor(self.jar)]
        if base_url().startswith("https://"):
            handlers.append(urllib.request.HTTPSHandler(context=context or ssl_context()))
        self.opener = urllib.request.build_opener(*handlers)

    def request(self, method: str, path: str, body: dict[str, Any] | None = None):
        data = None
        headers = {"Accept": "application/json"}
        if body is not None:
            data = json.dumps(body).encode("utf-8")
            headers["Content-Type"] = "application/json"
        request = urllib.request.Request(
            f"{base_url()}{path}", data=data, method=method, headers=headers
        )
        try:
            with self.opener.open(request, timeout=20) as response:
                raw = response.read().decode("utf-8")
                return response.status, json.loads(raw) if raw else None
        except urllib.error.HTTPError as exc:
            raw = exc.read().decode("utf-8")
            return exc.code, json.loads(raw) if raw else None

    def get(self, path: str):
        return self.request("GET", path)

    def post(self, path: str, body: dict[str, Any] | None = None):
        return self.request("POST", path, body)

    def patch(self, path: str, body: dict[str, Any] | None = None):
        return self.request("PATCH", path, body)

    def delete(self, path: str):
        return self.request("DELETE", path)

    def post_multipart(
        self,
        path: str,
        fields: dict[str, str],
        files: list[tuple[str, str, bytes, str]],
    ):
        boundary = f"----records{uuid.uuid4().hex}"
        body = bytearray()
        for name, value in fields.items():
            body.extend(f"--{boundary}\r\n".encode())
            body.extend(f'Content-Disposition: form-data; name="{name}"\r\n\r\n'.encode())
            body.extend(value.encode())
            body.extend(b"\r\n")
        for field, filename, data, content_type in files:
            body.extend(f"--{boundary}\r\n".encode())
            body.extend(
                f'Content-Disposition: form-data; name="{field}"; filename="{filename}"\r\n'.encode()
            )
            body.extend(f"Content-Type: {content_type}\r\n\r\n".encode())
            body.extend(data)
            body.extend(b"\r\n")
        body.extend(f"--{boundary}--\r\n".encode())

        request = urllib.request.Request(
            f"{base_url()}{path}",
            data=bytes(body),
            method="POST",
            headers={
                "Content-Type": f"multipart/form-data; boundary={boundary}",
                "Accept": "application/json",
            },
        )
        try:
            with self.opener.open(request, timeout=120) as response:
                raw = response.read().decode("utf-8")
                return response.status, json.loads(raw) if raw else None
        except urllib.error.HTTPError as exc:
            raw = exc.read().decode("utf-8")
            return exc.code, json.loads(raw) if raw else None

    def get_raw(self, path: str):
        request = urllib.request.Request(f"{base_url()}{path}", method="GET")
        try:
            with self.opener.open(request, timeout=60) as response:
                return response.status, response.read(), dict(response.headers)
        except urllib.error.HTTPError as exc:
            return exc.code, exc.read(), dict(exc.headers)

    def html(self, path: str = "/") -> str:
        with self.opener.open(f"{base_url()}{path}", timeout=20) as response:
            return response.read().decode("utf-8", errors="replace")


def admin_credentials() -> tuple[str, str]:
    return (
        os.getenv("ACCEPTANCE_ADMIN_USERNAME", os.getenv("INITIAL_ADMIN_USERNAME", "admin")),
        os.getenv("ACCEPTANCE_ADMIN_PASSWORD", os.getenv("INITIAL_ADMIN_PASSWORD", "")),
    )


def login_admin(session: ApiSession | None = None) -> ApiSession:
    session = session or ApiSession()
    username, password = admin_credentials()
    new_password = os.getenv("ACCEPTANCE_ADMIN_NEW_PASSWORD", password + "-changed") if password else ""

    status, body = session.post(
        "/api/auth/login", {"username": username, "password": password}
    )
    used_password = password
    if status == 401 and new_password:
        status, body = session.post(
            "/api/auth/login", {"username": username, "password": new_password}
        )
        used_password = new_password
    assert status == 200, body

    if body["user"]["must_change_password"]:
        assert new_password, "ACCEPTANCE_ADMIN_NEW_PASSWORD is required for a forced change"
        changed, changed_body = session.post(
            "/api/auth/change-password",
            {"current_password": used_password, "new_password": new_password},
        )
        assert changed == 204, changed_body
    return session


def wait_job(session: ApiSession, job_id: str, timeout: int = 180) -> dict:
    import time as _time

    deadline = _time.monotonic() + timeout
    while _time.monotonic() < deadline:
        status, body = session.get(f"/api/excel/jobs/{job_id}")
        if status != 200:
            raise AssertionError(f"job lookup failed: {status} {body}")
        if body["status"] in ("completed", "failed"):
            return body
        _time.sleep(2)
    raise AssertionError(f"job {job_id} did not finish within {timeout}s")
