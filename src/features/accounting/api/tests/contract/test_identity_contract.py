"""Contract tests: Accounting (consumer) checks the REAL Admin & Identity API (provider), week 8.

What Accounting relies on (stufe4/identity_client.py, the same calls as the shared repo's
src/features/admin-identity/server/identity-client.ts):
  GET /auth/check?permission=<name>, session cookie erp_access_token
    -> 401 without a valid session, 200 {"allowed": bool} with one (403 also accepted as "no")
  GET /auth/session -> 401 without a session, else user_id, email, display_name, roles, is_active

Runs only when ADMIN_IDENTITY_API_URL is set explicitly (their default port 8000 is also the
Logistics port, so a guess could test the wrong service). The positive checks also need
ACCOUNTING_SESSION_TOKEN: the session token of the Accounting staff test user (in .env).

    ADMIN_IDENTITY_API_URL=http://localhost:<their port> python -m pytest tests/contract -v -rs
"""
import os
import re

import httpx
import pytest

from tests.contract.conftest import reachable
from logistics_client import load_dotenv

load_dotenv()
URL = os.environ.get("ADMIN_IDENTITY_API_URL", "").rstrip("/")
SESSION = os.environ.get("ACCOUNTING_SESSION_TOKEN", "").strip()


@pytest.fixture(scope="module")
def identity_url() -> str:
    if not URL:
        pytest.skip("ADMIN_IDENTITY_API_URL not set (the Admin & Identity port is not agreed yet)")
    if not reachable(URL):
        pytest.skip(f"Admin & Identity API not running at {URL}")
    return URL


@pytest.fixture(scope="module")
def staff_session(identity_url) -> str:
    if not SESSION:
        pytest.skip("ACCOUNTING_SESSION_TOKEN not set (session of the Accounting staff test user)")
    return SESSION


def check(url: str, permission: str, session=None) -> httpx.Response:
    cookies = {"erp_access_token": session} if session else None
    return httpx.get(f"{url}/auth/check", params={"permission": permission}, cookies=cookies, timeout=5)


def test_check_without_session_is_401(identity_url):
    assert check(identity_url, "invoices:read").status_code == 401


def test_check_with_unknown_session_is_401(identity_url):
    assert check(identity_url, "invoices:read", "not-a-real-session").status_code == 401


def test_session_without_session_is_401(identity_url):
    assert httpx.get(f"{identity_url}/auth/session", timeout=5).status_code == 401


@pytest.mark.parametrize("permission", ["invoices:read", "invoices:write"])
def test_staff_session_is_allowed_accounting_permissions(identity_url, staff_session, permission):
    r = check(identity_url, permission, staff_session)
    assert r.status_code == 200, f"/auth/check?permission={permission} answered {r.status_code}"
    assert r.json() == {"allowed": True}, "the Accounting staff user needs invoices:read and invoices:write"


def test_staff_session_shape(identity_url, staff_session):
    r = httpx.get(f"{identity_url}/auth/session", cookies={"erp_access_token": staff_session}, timeout=5)
    assert r.status_code == 200
    body = r.json()
    assert re.fullmatch(r"usr_[0-9a-f]{32}", body["user_id"])
    assert isinstance(body["email"], str) and isinstance(body["display_name"], str)
    assert isinstance(body["roles"], list) and body["is_active"] is True
