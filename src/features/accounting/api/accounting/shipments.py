"""Accounting -> Logistics flow: rules for "a paid order automatically gets a shipment".

Pure functions only, no HTTP and no storage, so every rule here is testable without a
running Logistics API. The HTTP call lives in stufe4/logistics_client.py and the state
(which invoice has which shipment status) in stufe4/erp_accounting_api.py.

Agreed with Logistics (docs/session7/flow.md):
- After a payment is booked, Accounting calls Logistics POST /shipments with
  orderId, customerId, paymentStatus "PAID", shippingAddress, shippingMethod and
  paymentReference (our payment_id).
- orderId is STOREFRONT's order ID, unchanged (O-123456), because the Storefront
  tracking page looks shipments up by it. Our own order_id is ORD-123456 with the same
  number; the number must be the same in all three modules.
- 201 -> shipment created, keep shipmentId.  409 -> the order already has a shipment
  (body {"error": {"code": "ORDER_ALREADY_HAS_SHIPMENT", ...}}, no shipmentId), treat
  as success.  422 -> the data is wrong, a human must fix it (no automatic retry).
  Logistics down / any other answer -> keep "paid, shipment pending" and retry later.

Shipment status of an invoice (field `shipment.status`):
  not_required      the order has no shipping address (nothing to ship)
  awaiting_payment  shipping address known, invoice still open
  pending           paid, shipment not created yet (Logistics down or error); retried
  created           Logistics confirmed the shipment (201 or 409)
  rejected          Logistics refused the data (422) or our token (401/403); needs a human
"""
from __future__ import annotations

import re
from typing import Optional, Tuple

SHIPMENT_STATUSES = ("not_required", "awaiting_payment", "pending", "created", "rejected")
SHIPPING_METHODS = ("STANDARD", "EXPRESS")
ADDRESS_FIELDS = ("recipient_name", "street", "postal_code", "city", "country")
MAX_FIELD_LENGTH = 100  # address lines are short; long free text is refused (see threat list)
_COUNTRY = re.compile(r"^[A-Z]{2}$")


def storefront_order_id(order_id: str, given: Optional[str] = None) -> str:
    """Storefront's ID of the order (O-123456). Taken from the order if Storefront sent it,
    otherwise derived from our ORD-123456. Raises ValueError if the numbers differ."""
    number = order_id[len("ORD-"):] if order_id.startswith("ORD-") else None
    if not number:
        raise ValueError(f"order_id must start with 'ORD-', got {order_id!r}")
    if given is None:
        return f"O-{number}"
    if not isinstance(given, str) or not given.startswith("O-"):
        raise ValueError(f"storefront_order_id must start with 'O-' like 'O-123456', got {given!r}")
    if given[len("O-"):] != number:
        raise ValueError(f"storefront_order_id {given!r} and order_id {order_id!r} must have the same number")
    return given


def validate_shipping(order: dict) -> Optional[dict]:
    """Return {"shipping_address": {...}, "shipping_method": ...} or None if the order has
    no shipping address. Raises ValueError for an incomplete or invalid address."""
    address = order.get("shipping_address")
    method = order.get("shipping_method")
    if address is None:
        if method is not None:
            raise ValueError("shipping_method was given without shipping_address")
        return None
    if not isinstance(address, dict):
        raise ValueError(f"shipping_address must be an object, got {address!r}")
    unknown = set(address) - set(ADDRESS_FIELDS)
    if unknown:
        raise ValueError(f"shipping_address has unknown fields: {sorted(unknown)}")
    clean = {}
    for name in ADDRESS_FIELDS:
        value = address.get(name)
        if not isinstance(value, str) or not value.strip():
            raise ValueError(f"shipping_address.{name} is required and must be a non-empty string")
        value = value.strip()
        if len(value) > MAX_FIELD_LENGTH:
            raise ValueError(f"shipping_address.{name} is longer than {MAX_FIELD_LENGTH} characters")
        clean[name] = value
    if not _COUNTRY.match(clean["country"]):
        raise ValueError(f"shipping_address.country must be a 2-letter code in capitals like 'DE', "
                         f"got {clean['country']!r}")
    method = "STANDARD" if method is None else method
    if method not in SHIPPING_METHODS:
        raise ValueError(f"shipping_method must be one of {list(SHIPPING_METHODS)}, got {method!r}")
    return {"shipping_address": clean, "shipping_method": method}


def build_shipment_request(storefront_id: str, customer_id: Optional[str], shipping: dict,
                           payment_id: Optional[str]) -> dict:
    """The body for Logistics POST /shipments (their field names, camelCase).
    storefront_id is Storefront's order ID (O-123456), see storefront_order_id()."""
    if not customer_id:
        raise ValueError(f"order {storefront_id} has no customer_id; Logistics needs it for the shipment")
    address = shipping["shipping_address"]
    body = {
        "orderId": storefront_id,
        "customerId": customer_id,
        "paymentStatus": "PAID",
        "shippingAddress": {
            "recipientName": address["recipient_name"],
            "street": address["street"],
            "postalCode": address["postal_code"],
            "city": address["city"],
            "country": address["country"],
        },
        "shippingMethod": shipping["shipping_method"],
    }
    if payment_id:
        body["paymentReference"] = payment_id
    return body


def classify_response(status_code: int, body: object) -> Tuple[str, Optional[str], Optional[str]]:
    """Turn the Logistics answer into (shipment_status, shipment_id, error_text).

    status_code 0 means Logistics was not reachable (connection refused, timeout)."""
    data = body if isinstance(body, dict) else {}
    shipment_id = data.get("shipmentId") or data.get("shipment_id")
    shipment_id = str(shipment_id) if shipment_id else None
    error = data.get("error")
    if isinstance(error, dict):  # Logistics: {"error": {"code": "...", "message": "..."}}
        error = " ".join(str(error[k]) for k in ("code", "message") if error.get(k))
    detail = _short(data.get("detail") or data.get("message") or error or "")
    if status_code == 201:
        if not shipment_id:
            return "pending", None, "Logistics answered 201 without shipmentId"
        return "created", shipment_id, None
    if status_code == 409:
        return "created", shipment_id, None  # agreed: the order already has a shipment
    if status_code == 422:
        return "rejected", None, f"Logistics refused the shipment data (422){': ' + detail if detail else ''}"
    if status_code in (401, 403):
        return "rejected", None, f"Logistics refused our token ({status_code}); check LOGISTICS_API_TOKEN"
    if status_code == 0:
        return "pending", None, "Logistics not reachable; will retry"
    return "pending", None, f"Logistics answered {status_code}; will retry"


def _short(text: object, limit: int = 200) -> str:
    """Error text from another module is untrusted: keep it short and on one line."""
    s = " ".join(str(text).split())
    return s if len(s) <= limit else s[:limit] + " …"
