"""A stand-in for the Logistics API, built only from what Logistics told us (flow.md, their
message of session 7). For our own tests and for practising when their API is not running.
The real contract tests run against THEIR API (tests/contract/), never against this file.

    python stufe6/fake_logistics_api.py            # http://localhost:8000, token: test-token

Agreed behaviour of POST /shipments:
  201 + shipmentId         created
  409                      this order already has a shipment
  422                      invalid data (shippingMethod not STANDARD/EXPRESS, missing field, ...)
  401                      missing or wrong Bearer token
"""
from __future__ import annotations

import itertools
import os
from typing import Dict, Optional

from fastapi import Body, FastAPI, Request
from fastapi.responses import JSONResponse

TOKEN = os.environ.get("FAKE_LOGISTICS_TOKEN", "test-token")
ADDRESS_FIELDS = ("recipientName", "street", "postalCode", "city", "country")

app = FastAPI(title="Fake Logistics API (Accounting tests only)", version="0.0.0")
SHIPMENTS: Dict[str, dict] = {}
_ids = itertools.count(1)
REQUESTS: list = []  # every POST body, so tests can check what Accounting sent


def reset() -> None:
    global _ids
    SHIPMENTS.clear()
    REQUESTS.clear()
    _ids = itertools.count(1)


def _invalid(body: dict) -> Optional[str]:
    for name in ("orderId", "customerId", "paymentStatus", "shippingAddress", "shippingMethod"):
        if name not in body:
            return f"{name} is required"
    if not str(body["orderId"]).startswith(("O-", "ORD-")):  # they accept both formats
        return "orderId must look like O-123456"
    if body["paymentStatus"] != "PAID":
        return "paymentStatus must be PAID"
    if body["shippingMethod"] not in ("STANDARD", "EXPRESS"):
        return "shippingMethod must be STANDARD or EXPRESS"
    address = body["shippingAddress"]
    if not isinstance(address, dict) or any(not address.get(f) for f in ADDRESS_FIELDS):
        return f"shippingAddress needs {', '.join(ADDRESS_FIELDS)}"
    return None


@app.post("/shipments")
async def create_shipment(request: Request, body: dict = Body(...)):
    if request.headers.get("authorization") != f"Bearer {TOKEN}":
        return JSONResponse(status_code=401, content={"detail": "missing or invalid token"})
    REQUESTS.append(body)
    problem = _invalid(body)
    if problem:
        return JSONResponse(status_code=422, content={"error": {"code": "VALIDATION_ERROR", "message": problem}})
    for shipment in SHIPMENTS.values():
        if shipment["orderId"] == body["orderId"]:
            return JSONResponse(status_code=409, content={"error": {  # their format: no shipmentId
                "code": "ORDER_ALREADY_HAS_SHIPMENT",
                "message": f"order {body['orderId']} already has a shipment"}})
    shipment_id = f"SHP-{next(_ids):05d}"
    shipment = {"shipmentId": shipment_id, "orderId": body["orderId"], "customerId": body["customerId"],
                "status": "CREATED", "shippingMethod": body["shippingMethod"],
                "shippingAddress": body["shippingAddress"], "paymentReference": body.get("paymentReference")}
    SHIPMENTS[shipment_id] = shipment
    return JSONResponse(status_code=201, content=shipment)


@app.get("/shipments")
def list_shipments(orderId: Optional[str] = None) -> dict:
    return {"shipments": [s for s in SHIPMENTS.values() if orderId is None or s["orderId"] == orderId]}


@app.get("/shipments/{shipment_id}")
def get_shipment(shipment_id: str):
    if shipment_id not in SHIPMENTS:
        return JSONResponse(status_code=404, content={"detail": f"shipment {shipment_id} not found"})
    return SHIPMENTS[shipment_id]


if __name__ == "__main__":
    import uvicorn

    port = int(os.environ.get("FAKE_LOGISTICS_PORT", "8000"))
    print(f"Fake Logistics API on http://localhost:{port}  (token: {TOKEN})", flush=True)
    uvicorn.run(app, host="127.0.0.1", port=port, log_level="warning")
