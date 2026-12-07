"""One login (demo story step a): Logistics asks Admin & Identity about the forwarded session cookie.

The stub below answers like Admin & Identity's contract (src/features/admin-identity/api/openapi.yaml 1.1.0). When that
file is present, the stub's answers are validated against it, so a wrong idea of the contract fails here.
"""

import runpy
import socket
import sys
import threading
import time
from pathlib import Path

import pytest
import uvicorn
import yaml
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.testclient import TestClient
from jsonschema import Draft202012Validator

import identity_session as ids

IDENTITY_CONTRACT = Path(__file__).resolve().parents[3] / "admin-identity" / "api" / "openapi.yaml"
ACTOR = {"userId": "u1", "emailVerified": True}


def contract_validate(body, schema_ref):
    if not IDENTITY_CONTRACT.exists():
        return
    spec = yaml.safe_load(IDENTITY_CONTRACT.read_text(encoding="utf-8"))
    Draft202012Validator({"$ref": schema_ref, "components": spec["components"]}).validate(body)


@pytest.mark.skipif(not IDENTITY_CONTRACT.exists(), reason="Admin & Identity's contract is not next to this module (e.g. in the ZIP)")
def test_the_stub_is_checked_against_the_real_contract():
    spec = yaml.safe_load(IDENTITY_CONTRACT.read_text(encoding="utf-8"))
    assert spec["info"]["version"] >= "1.1.0" and "/api/v1/identity/check" in spec["paths"]
    with pytest.raises(Exception):  # a wrong actor shape must be rejected, otherwise the check proves nothing
        contract_validate({"userId": 5}, "#/components/schemas/Actor")


def make_stub(seen: list):
    stub = FastAPI()

    @stub.get("/api/v1/identity/check")
    async def check(request: Request, permission: str):
        cookie = request.headers.get("cookie", "")
        seen.append({"cookie": cookie, "permission": permission})
        if "better-auth.session_token=expired" in cookie or "better-auth.session_token" not in cookie:
            body = {"error": {"code": "UNAUTHENTICATED", "message": "Sign in"}}
            return JSONResponse(body, status_code=401)
        if "better-auth.session_token=customer" in cookie or not permission.startswith("logistics:"):
            body = {"error": {"code": "FORBIDDEN", "message": "No permission"}}
            return JSONResponse(body, status_code=403)
        if "better-auth.session_token=broken" in cookie:
            return JSONResponse({"error": {"code": "SERVICE_UNAVAILABLE", "message": "db"}}, status_code=503)
        body = {"data": {"permission": permission, "actor": ACTOR}}
        contract_validate(body["data"]["actor"], "#/components/schemas/Actor")
        return JSONResponse(body, headers={"Cache-Control": "no-store"})

    return stub


@pytest.fixture(scope="module")
def identity():
    seen: list = []
    sock = socket.socket()
    sock.bind(("127.0.0.1", 0))
    port = sock.getsockname()[1]
    sock.close()
    server = uvicorn.Server(uvicorn.Config(make_stub(seen), host="127.0.0.1", port=port, log_level="warning"))
    thread = threading.Thread(target=server.run, daemon=True)
    thread.start()
    deadline = time.time() + 15
    while not server.started:
        assert time.time() < deadline
        time.sleep(0.05)
    yield f"http://127.0.0.1:{port}", seen
    server.should_exit = True
    thread.join(10)


@pytest.fixture
def adapter(identity, monkeypatch):
    url, seen = identity
    seen.clear()
    for name, value in {"LOGISTICS_API_TOKEN": "tok-internal", "LOGISTICS_STOREFRONT_TOKEN": "tok-sf",
                        "LOGISTICS_IDENTITY_URL": url, "LOGISTICS_ALLOW_RESET": "1"}.items():
        monkeypatch.setenv(name, value)
    monkeypatch.delitem(sys.modules, "erp_logistics_api", raising=False)
    app = runpy.run_module("demo_api")["app"]
    with TestClient(app) as client:
        yield client, seen


def session(value):
    return {"Cookie": f"theme=dark; better-auth.session_token={value}; other=secret"}


# --- pure rules -----------------------------------------------------------------------------------


@pytest.mark.parametrize(
    "method,path,expected",
    [
        ("GET", "/shipments", "logistics:shipments:read"),
        ("GET", "/shipments/S-2001", "logistics:shipments:read"),
        ("GET", "/shipments/S-2001/events", "logistics:shipments:read"),
        ("POST", "/shipments", "logistics:shipments:write"),
        ("POST", "/shipments/S-2001/status-updates", "logistics:shipments:write"),
        ("GET", "/stock", "logistics:stock:read"),
        ("GET", "/stock/M1", "logistics:stock:read"),
        ("PUT", "/stock/M1", "logistics:stock:write"),
        ("POST", "/stock/reservations", "logistics:stock:write"),
        ("POST", "/stock/reservations/O-1/release", "logistics:stock:write"),
        ("POST", "/reset", None),
        ("DELETE", "/shipments/S-2001", None),
        ("GET", "/stock/reservations", None),
        ("GET", "/shipments/not-an-id", None),
    ],
)
def test_each_operation_needs_the_agreed_permission(method, path, expected):
    assert ids.required_permission(method, path) == expected


def test_only_the_session_cookie_is_forwarded():
    assert ids.session_cookie("theme=dark; better-auth.session_token=abc; x=y") == "better-auth.session_token=abc"
    assert ids.session_cookie("__Secure-better-auth.session_token=s1") == "__Secure-better-auth.session_token=s1"
    assert ids.session_cookie("theme=dark") is None
    assert ids.session_cookie("better-auth.session_token=") is None


# --- through the adapter, against the stub of Admin & Identity ------------------------------------


def test_staff_with_the_permission_is_let_in_and_only_the_session_cookie_reaches_identity(adapter):
    client, seen = adapter
    r = client.get("/shipments", headers=session("staff"))
    assert r.status_code == 200
    assert seen == [{"cookie": "better-auth.session_token=staff", "permission": "logistics:shipments:read"}]


def test_a_write_needs_the_write_permission(adapter):
    client, seen = adapter
    client.put("/stock/M1", headers=session("staff"), json={"onHand": 5})
    assert seen[-1]["permission"] == "logistics:stock:write"


def test_no_cookie_expired_session_and_missing_permission_are_refused_with_the_right_status(adapter):
    client, seen = adapter
    assert client.get("/shipments").status_code == 401 and seen == []  # no cookie: identity is not even asked
    assert client.get("/shipments", headers=session("expired")).status_code == 401
    forbidden = client.get("/shipments", headers=session("customer"))
    assert forbidden.status_code == 403 and forbidden.json()["error"]["code"] == "FORBIDDEN"


def test_identity_error_fails_closed_with_503(adapter):
    client, _ = adapter
    assert client.get("/shipments", headers=session("broken")).status_code == 503


def test_a_user_session_can_never_reset_the_service(adapter):
    client, seen = adapter
    r = client.post("/reset", headers=session("staff"))
    assert r.status_code == 403 and seen == []


def test_service_tokens_still_work_and_skip_identity(adapter):
    client, seen = adapter
    assert client.get("/stock", headers={"Authorization": "Bearer tok-sf"}).status_code == 200
    assert client.post("/reset", headers={"Authorization": "Bearer tok-internal"}).status_code == 200
    assert seen == []


def test_without_an_identity_url_only_tokens_work(monkeypatch):
    monkeypatch.setenv("LOGISTICS_API_TOKEN", "tok-internal")
    monkeypatch.delenv("LOGISTICS_IDENTITY_URL", raising=False)
    monkeypatch.delitem(sys.modules, "erp_logistics_api", raising=False)
    app = runpy.run_module("demo_api")["app"]
    with TestClient(app) as client:
        assert client.get("/shipments", headers=session("staff")).status_code == 401
