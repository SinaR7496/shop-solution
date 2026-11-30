"""Stand-in for the Admin & Identity API, ONLY for our own tests (week 8, "one login").

It answers the two calls the shared repo's identity adapter makes
(src/features/admin-identity/server/identity-client.ts):
  GET /auth/session                      -> the user of the session cookie, or 401
  GET /auth/check?permission=<name>      -> {"allowed": true|false}, or 401
The session arrives as the cookie `erp_access_token`. The real service is run by the
Admin & Identity team; tests/contract/test_identity_contract.py checks it when it runs.

Sessions (fixed, harmless test values, not secrets):
  staff-session      Accounting staff: accounting:invoices:read, accounting:invoices:write
  reader-session     read only: accounting:invoices:read
  customer-session   a customer: no Accounting permission
"""
from __future__ import annotations

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

SESSIONS = {
    "staff-session": {"user_id": "usr_" + "a" * 32, "email": "staff@accounting.test",
                      "display_name": "Accounting Staff", "roles": ["accounting_staff"],
                      "permissions": {"accounting:invoices:read", "accounting:invoices:write"}},
    "reader-session": {"user_id": "usr_" + "b" * 32, "email": "reader@accounting.test",
                       "display_name": "Read Only", "roles": ["accounting_reader"],
                       "permissions": {"accounting:invoices:read"}},
    "customer-session": {"user_id": "usr_" + "c" * 32, "email": "customer@shop.test",
                         "display_name": "Test Customer", "roles": ["customer"], "permissions": set()},
}
CHECKS = []  # (session, permission) of every /auth/check call, for the tests

app = FastAPI(title="Stand-in Admin & Identity API (tests only)")


def _user(request: Request):
    return SESSIONS.get(request.cookies.get("erp_access_token", ""))


@app.get("/auth/session")
def session(request: Request):
    user = _user(request)
    if user is None:
        return JSONResponse(status_code=401, content={"detail": "not signed in"})
    return {k: v for k, v in user.items() if k != "permissions"} | {"is_active": True}


@app.get("/auth/check")
def check(request: Request, permission: str):
    CHECKS.append((request.cookies.get("erp_access_token"), permission))
    user = _user(request)
    if user is None:
        return JSONResponse(status_code=401, content={"detail": "not signed in"})
    return {"allowed": permission in user["permissions"]}
