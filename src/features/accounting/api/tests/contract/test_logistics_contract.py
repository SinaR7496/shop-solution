"""Contract tests: Accounting (consumer) checks the Logistics API (provider).

Written by Accounting, run against the Logistics team's REAL running API, using THEIR
openapi.yaml (contracts/logistics/openapi.yaml). Lecture 7, slide 13: if a field we rely
on disappears or a status code changes, these tests fail at once.

    python -m pytest tests/contract -v -rs      # their API on :8000, token in .env

Each test creates its own order ID, so it can run against their in-memory data any time.
"""
import random
import urllib.request

import pytest

from accounting.shipments import build_shipment_request, validate_shipping
from tests.contract.schema_check import check, json_schema

ADDRESS = {"recipient_name": "Contract Test", "street": "Hauptstr. 5", "postal_code": "94469",
           "city": "Deggendorf", "country": "DE"}


def new_order_id() -> str:
    return f"O-9{random.randint(0, 99_999):05d}"  # Storefront format O-123456, unlikely to clash


def our_request(order_id: str, method: str = "STANDARD") -> dict:
    """Exactly the body Accounting sends in production (same function)."""
    shipping = validate_shipping({"shipping_address": ADDRESS, "shipping_method": method})
    return build_shipment_request(order_id, "CUS-CONTRACT", shipping, "PAY-CONTRACT-1")


# ---------------------------------------------------------------- static: their spec vs our request
def test_spec_declares_the_status_codes_we_handle(create_shipment_op):
    codes = {str(c) for c in create_shipment_op.get("responses", {})}
    missing = {"201", "409", "422"} - codes
    assert not missing, f"POST /shipments does not document {missing}, but flow.md relies on them"


def test_our_request_matches_their_request_schema(logistics_spec, create_shipment_op):
    schema = json_schema(logistics_spec, create_shipment_op)
    assert schema, "POST /shipments has no JSON request schema"
    for method in ("STANDARD", "EXPRESS"):
        problems = check(logistics_spec, schema, our_request("O-100001", method))
        assert not problems, "our request breaks their contract:\n" + "\n".join(problems)


def test_their_201_response_has_shipment_id(logistics_spec, create_shipment_op):
    schema = json_schema(logistics_spec, create_shipment_op, "201")
    from tests.contract.schema_check import resolve
    props = resolve(logistics_spec, schema).get("properties", {})
    assert "shipmentId" in props, "201 response has no shipmentId; Accounting stores it"


# ---------------------------------------------------------------- live: their running API
def test_create_shipment_returns_201_matching_contract(logistics_spec, create_shipment_op, logistics_api):
    status, body = logistics_api.create_shipment(our_request(new_order_id()))
    assert status == 201, f"expected 201, got {status}: {body}"
    problems = check(logistics_spec, json_schema(logistics_spec, create_shipment_op, "201"), body)
    assert not problems, "201 response breaks the contract:\n" + "\n".join(problems)
    assert body.get("shipmentId"), "no shipmentId in the 201 response"


def test_second_shipment_for_same_order_is_409(logistics_api):
    order_id = new_order_id()
    first, _ = logistics_api.create_shipment(our_request(order_id))
    assert first == 201
    second, body = logistics_api.create_shipment(our_request(order_id))
    assert second == 409, f"expected 409 for a second shipment of {order_id}, got {second}: {body}"


@pytest.mark.parametrize("breakage", [
    lambda b: b.update(shippingMethod="express"),                     # lower case
    lambda b: b["shippingAddress"].pop("postalCode"),
    lambda b: b.pop("orderId"),
])
def test_invalid_data_is_422(logistics_api, breakage):
    body = our_request(new_order_id())
    breakage(body)
    status, answer = logistics_api.create_shipment(body)
    assert status == 422, f"expected 422, got {status}: {answer}"


def test_missing_token_is_refused(logistics_api):
    from logistics_client import LogisticsClient
    no_token = LogisticsClient(base_url=logistics_api.base_url, token="")
    status, _ = no_token.create_shipment(our_request(new_order_id()))
    assert status in (401, 403), f"POST /shipments without token answered {status}"


def test_get_shipment_by_id_if_in_contract(logistics_spec, logistics_api):
    """Optional: if their contract offers GET /shipments/{id}, the shipment we created is there."""
    item_paths = [p for p, ops in logistics_spec["paths"].items()
                  if p.startswith("/shipments/{") and p.count("/") == 2 and "get" in ops]
    if not item_paths:
        pytest.skip("no GET /shipments/{id} in the Logistics contract")
    status, body = logistics_api.create_shipment(our_request(new_order_id()))
    assert status == 201
    url = logistics_api.base_url + item_paths[0].split("{")[0] + body["shipmentId"]
    request = urllib.request.Request(url, headers={"Authorization": f"Bearer {logistics_api.token}"})
    with urllib.request.urlopen(request, timeout=5) as r:
        import json
        assert json.load(r).get("shipmentId") == body["shipmentId"]
