"""Week 8 "one login": check the shared Admin & Identity session for an Accounting request.

Same contract the shared repo uses (src/features/admin-identity/server/identity-client.ts):
forward only the session cookie `erp_access_token` to Admin & Identity
`GET {ADMIN_IDENTITY_API_URL}/auth/check?permission=<permission>`, which answers
`{"allowed": true|false}`, 401 without a valid session, 403 when the permission is missing.

Accounting asks for `accounting:invoices:read` (every GET) and `accounting:invoices:write` (every
POST; both configurable: ACCOUNTING_READ_PERMISSION, ACCOUNTING_WRITE_PERMISSION). The names
are our proposal to Admin & Identity (docs/session8/messages.md).

The session reaches Accounting as the cookie (browser, same site) or as
`Authorization: Bearer <session token>` (MCP server and other services forward it).
The token is never logged.
"""
from __future__ import annotations

import os
from typing import Optional

import httpx

COOKIE_NAME = "erp_access_token"
TIMEOUT_S = 3.0

ALLOWED, FORBIDDEN, UNAUTHENTICATED, UNAVAILABLE = "allowed", "forbidden", "unauthenticated", "unavailable"


def identity_base_url() -> str:
    return os.environ.get("ADMIN_IDENTITY_API_URL", "http://localhost:8000").rstrip("/")


def session_token(cookie_value: Optional[str], authorization: Optional[str]) -> Optional[str]:
    """The session from the cookie, else from 'Authorization: Bearer ...'. None if neither."""
    if cookie_value:
        return cookie_value
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization[len("bearer "):].strip()
        return token or None
    return None


def check_permission(token: Optional[str], permission: str) -> str:
    """Ask Admin & Identity whether this session may do `permission`.
    Returns ALLOWED, FORBIDDEN, UNAUTHENTICATED or UNAVAILABLE. Never raises."""
    if not token:
        return UNAUTHENTICATED
    try:
        response = httpx.get(f"{identity_base_url()}/auth/check", params={"permission": permission},
                             cookies={COOKIE_NAME: token}, timeout=TIMEOUT_S, follow_redirects=False)
    except httpx.HTTPError:
        return UNAVAILABLE
    if response.status_code == 401:
        return UNAUTHENTICATED
    if response.status_code == 403:
        return FORBIDDEN
    if response.status_code != 200:
        return UNAVAILABLE
    try:
        allowed = response.json().get("allowed")
    except (ValueError, AttributeError):
        return UNAVAILABLE
    if allowed is True:
        return ALLOWED
    if allowed is False:
        return FORBIDDEN
    return UNAVAILABLE
