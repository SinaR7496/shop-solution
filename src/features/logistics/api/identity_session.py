"""One login for Logistics: ask Admin & Identity whether the forwarded session may do an operation.

Follows Admin & Identity's contract (src/features/admin-identity/api/openapi.yaml 1.1.0, "Outside the app"):
forward the user's Better Auth session cookie to GET /api/v1/identity/check?permission=<name>. There is no shared
secret. 200 = allowed, 401 = no valid session, 403 = signed in without the permission (an unknown permission name
is also 403), anything else = unavailable. The check fails closed.

Permission names are Logistics' proposal (see constitution.md); until Admin & Identity adds them, every staff
session is answered 403, which is the safe result.
"""

import re
from typing import Literal

import httpx

COOKIE_NAMES = ("better-auth.session_token", "__Secure-better-auth.session_token")
Result = Literal["allowed", "unauthenticated", "forbidden", "unavailable"]

_SHIPMENT = r"/shipments(?:/S-[0-9]{4,}(?:/events)?)?"
_STOCK_ITEM = r"/stock/(?!reservations)[A-Za-z0-9][A-Za-z0-9_-]*"


def required_permission(method: str, path: str) -> str | None:
    """The permission a staff session needs for this operation, or None if sessions may not use it (e.g. /reset)."""
    path = path.rstrip("/") or "/"
    if method == "GET" and re.fullmatch(_SHIPMENT, path):
        return "logistics:shipments:read"
    if method == "POST" and (path == "/shipments" or re.fullmatch(r"/shipments/S-[0-9]{4,}/status-updates", path)):
        return "logistics:shipments:write"
    if method == "GET" and (path == "/stock" or re.fullmatch(_STOCK_ITEM, path)):
        return "logistics:stock:read"
    if (method == "PUT" and re.fullmatch(_STOCK_ITEM, path)) or (
        method == "POST" and (path == "/stock/reservations" or re.fullmatch(r"/stock/reservations/[A-Z]+-[0-9]+/release", path))
    ):
        return "logistics:stock:write"
    return None


def session_cookie(cookie_header: str) -> str | None:
    """Only the session cookie is forwarded, never the other cookies of the browser."""
    for part in cookie_header.split(";"):
        name, _, value = part.strip().partition("=")
        if name in COOKIE_NAMES and value:
            return f"{name}={value}"
    return None


async def check_session(cookie_header: str, permission: str, identity_url: str, client: httpx.AsyncClient | None = None) -> Result:
    cookie = session_cookie(cookie_header)
    if cookie is None:
        return "unauthenticated"
    owns_client = client is None
    client = client or httpx.AsyncClient(timeout=8)
    try:
        response = await client.get(
            identity_url.rstrip("/") + "/api/v1/identity/check",
            params={"permission": permission},
            headers={"Cookie": cookie},
        )
    except httpx.HTTPError:
        return "unavailable"
    finally:
        if owns_client:
            await client.aclose()
    if response.status_code == 200:
        return "allowed"
    return {401: "unauthenticated", 403: "forbidden"}.get(response.status_code, "unavailable")
