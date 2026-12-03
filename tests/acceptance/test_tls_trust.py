from __future__ import annotations

import os
import socket
import ssl

import pytest

from .helpers import ApiSession, base_url, http, login_admin, require_stack, ssl_context

pytestmark = pytest.mark.acceptance


def test_served_chain_is_trusted_by_exported_root():
    require_stack()
    ca_file = os.getenv("ACCEPTANCE_CA_FILE")
    if not ca_file or not os.path.exists(ca_file):
        pytest.skip("Set ACCEPTANCE_CA_FILE to the exported caddy root.crt")

    context = ssl.create_default_context(cafile=ca_file)
    status, body = http("GET", "/healthz", context=context)
    assert status == 200, body


def test_certificate_covers_the_site_address():
    require_stack()
    ca_file = os.getenv("ACCEPTANCE_CA_FILE")
    if not ca_file or not os.path.exists(ca_file):
        pytest.skip("Set ACCEPTANCE_CA_FILE to the exported caddy root.crt")

    host = base_url().split("://", 1)[-1].split("/", 1)[0]
    port = 443
    if ":" in host:
        host, port_text = host.rsplit(":", 1)
        port = int(port_text)

    context = ssl.create_default_context(cafile=ca_file)
    context.check_hostname = False
    with socket.create_connection((host, port), timeout=10) as raw:
        with context.wrap_socket(raw, server_hostname=host) as tls:
            certificate = tls.getpeercert()
            assert certificate, "no peer certificate presented"
            names = {value for kind, value in certificate.get("subjectAltName", ()) if kind in ("DNS", "IP Address")}
            assert host in names or "localhost" in names, names


def test_signed_in_status_uses_the_trusted_chain():
    require_stack()
    ca_file = os.getenv("ACCEPTANCE_CA_FILE")
    if not ca_file or not os.path.exists(ca_file):
        pytest.skip("Set ACCEPTANCE_CA_FILE to the exported caddy root.crt")
    session = ApiSession(ssl.create_default_context(cafile=ca_file))
    login_admin(session)
    status, body = session.get("/api/status")
    assert status in (200, 503), body
