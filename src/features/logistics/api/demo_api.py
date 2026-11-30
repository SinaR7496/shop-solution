"""Opt-in local adapter. Original Session 5 domain API is unchanged."""
import os
import re
import secrets
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from erp_logistics_api import app
TOKEN = os.environ.get("LOGISTICS_API_TOKEN")
if not TOKEN:
    raise RuntimeError("Set LOGISTICS_API_TOKEN before running the local adapter")
ACCOUNTING_TOKEN = os.environ.get("LOGISTICS_ACCOUNTING_TOKEN")
STOREFRONT_TOKEN = os.environ.get("LOGISTICS_STOREFRONT_TOKEN")
configured_tokens = [token for token in (TOKEN, ACCOUNTING_TOKEN, STOREFRONT_TOKEN) if token]
if len(set(configured_tokens)) != len(configured_tokens):
    raise RuntimeError("Use distinct tokens for Logistics, Accounting and Storefront")


def has_token(authorization: bytes, token: str | None) -> bool:
    return bool(token) and secrets.compare_digest(
        authorization, f"Bearer {token}".encode("utf-8")
    )


app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"], allow_methods=["GET", "POST"], allow_headers=["Authorization", "Content-Type"])
@app.middleware("http")
async def require_demo_token(request, call_next):
    # /shipping/methods (contract 1.2.0) is public read-only checkout data, so it needs no token.
    guarded = request.url.path.startswith(("/shipments", "/stock", "/reset"))
    if guarded and request.method != "OPTIONS":
        authorization = request.headers.get("authorization", "").encode("latin-1")
        if has_token(authorization, TOKEN):
            return await call_next(request)
        path = request.url.path.rstrip("/")
        if has_token(authorization, ACCOUNTING_TOKEN):
            allowed = request.method == "POST" and path == "/shipments"
        elif has_token(authorization, STOREFRONT_TOKEN):
            lookup = path == "/shipments" and bool(request.query_params.get("orderId"))
            history = re.fullmatch(r"/shipments/S-[0-9]{4,}/events", path)
            # Stock (1.4.0): Storefront reads stock, reserves at checkout and releases. It never sets stock or resets.
            stock_read = request.method == "GET" and (path == "/stock" or re.fullmatch(r"/stock/(?!reservations)[A-Za-z0-9][A-Za-z0-9_-]*", path) is not None)
            reserve = request.method == "POST" and (path == "/stock/reservations" or re.fullmatch(r"/stock/reservations/[A-Z]+-[0-9]+/release", path) is not None)
            allowed = (request.method == "GET" and (lookup or history is not None)) or stock_read or reserve
        else:
            return JSONResponse(status_code=401, content={"error": {"code": "UNAUTHENTICATED", "message": "A valid adapter token is required"}})
        if not allowed:
            return JSONResponse(status_code=403, content={"error": {"code": "FORBIDDEN", "message": "This service cannot perform that operation"}})
    return await call_next(request)
