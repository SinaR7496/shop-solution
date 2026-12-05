"""Contract 1.5.0: the Logistics gaps Accounting reported in its week 8 status report.

1. The contract did not declare the token the shared deployment requires.
2. The MCP server got 401 against the protected API.
3. Accounting's token could not read shipments, so after a 409 it could not find the shipment.
4. A 409 ORDER_ALREADY_HAS_SHIPMENT did not say which shipment exists, so Accounting showed none.
"""
import runpy
import sys

import pytest
from fastapi.testclient import TestClient
from jsonschema import Draft202012Validator

import erp_logistics_api as api
import mcp_server

ORDER = {
    "orderId": "O-200001",
    "customerId": "C-1",
    "paymentStatus": "PAID",
    "paymentReference": "PAY-1",
    "shippingMethod": "STANDARD",
    "shippingAddress": {
        "recipientName": "Lea Hoffmann",
        "street": "Musterstrasse 1",
        "postalCode": "94469",
        "city": "Deggendorf",
        "country": "DE",
    },
}
ACCOUNTING = {"Authorization": "Bearer accounting-test-token"}
STOREFRONT = {"Authorization": "Bearer storefront-test-token"}


def conforms(body, schema_name: str) -> None:
    schema = {"$ref": f"#/components/schemas/{schema_name}", "components": api.SPEC["components"]}
    Draft202012Validator(schema).validate(body)


@pytest.fixture
def protected(monkeypatch):
    """The token adapter (demo_api.py) with one token per partner, in its own module instance."""
    monkeypatch.setenv("LOGISTICS_API_TOKEN", "internal-test-token")
    monkeypatch.setenv("LOGISTICS_ACCOUNTING_TOKEN", "accounting-test-token")
    monkeypatch.setenv("LOGISTICS_STOREFRONT_TOKEN", "storefront-test-token")
    monkeypatch.delenv("LOGISTICS_IDENTITY_URL", raising=False)
    monkeypatch.delitem(sys.modules, "erp_logistics_api", raising=False)
    app = runpy.run_module("demo_api")["app"]
    with TestClient(app) as client:
        yield client


# 4. The 409 names the existing shipment


def test_a_second_create_answers_409_with_the_existing_shipment_id():
    api.reset_store()
    client = TestClient(api.app)
    first = client.post("/shipments", json=ORDER)
    assert first.status_code == 201
    again = client.post("/shipments", json=ORDER)
    assert again.status_code == 409
    body = again.json()
    conforms(body, "Error")
    assert body["error"]["code"] == "ORDER_ALREADY_HAS_SHIPMENT"
    assert body["error"]["shipmentId"] == first.json()["shipmentId"]
    assert first.json()["shipmentId"] in body["error"]["message"]
    assert len(client.get("/shipments?orderId=O-200001").json()["data"]) == 1


def test_other_errors_carry_no_shipment_id():
    api.reset_store()
    body = TestClient(api.app).get("/shipments/S-9999").json()
    conforms(body, "Error")
    assert "shipmentId" not in body["error"]


# 3. Accounting may look a shipment up by order, and nothing more


def test_accounting_finds_the_shipment_after_a_409(protected):
    created = protected.post("/shipments", headers=ACCOUNTING, json=ORDER)
    assert created.status_code == 201
    again = protected.post("/shipments", headers=ACCOUNTING, json=ORDER)
    assert again.status_code == 409
    found = protected.get("/shipments?orderId=O-200001", headers=ACCOUNTING)
    assert found.status_code == 200
    assert [s["shipmentId"] for s in found.json()["data"]] == [again.json()["error"]["shipmentId"]]


@pytest.mark.parametrize(
    "method, path",
    [
        ("GET", "/shipments"),
        ("GET", "/shipments/S-2001"),
        ("GET", "/shipments/S-2001/events"),
        ("POST", "/shipments/S-2001/status-updates"),
        ("GET", "/stock"),
        ("POST", "/stock/reservations"),
        ("POST", "/reset"),
    ],
)
def test_accounting_still_cannot_do_anything_else(protected, method, path):
    response = protected.request(method, path, headers=ACCOUNTING, json={})
    assert response.status_code == 403
    conforms(response.json(), "Error")


def test_missing_token_answers_401_in_the_contract_shape(protected):
    response = protected.get("/shipments?orderId=O-200001")
    assert response.status_code == 401
    conforms(response.json(), "Error")
    assert protected.get("/shipping/methods").status_code == 200  # still public


# 1. The contract declares the token


def test_contract_declares_the_bearer_token_and_its_answers():
    spec = api.SPEC
    assert spec["components"]["securitySchemes"]["bearerAuth"] == {
        "type": "http",
        "scheme": "bearer",
        "description": spec["components"]["securitySchemes"]["bearerAuth"]["description"],
    }
    assert spec["security"] == [{"bearerAuth": []}]
    assert spec["paths"]["/shipping/methods"]["get"]["security"] == []
    for path, operations in spec["paths"].items():
        if not path.startswith(("/shipments", "/stock", "/reset")):
            continue
        for method, operation in operations.items():
            assert "security" not in operation, f"{method} {path} must use the global bearer token"
            assert {"401", "403"} <= set(operation["responses"]), f"{method} {path}"


# 2. The MCP server sends the token


class _Response:
    is_success = True
    text = '{"data": []}'


def test_mcp_server_sends_the_token_when_set(monkeypatch):
    sent = {}

    def fake_request(method, url, timeout, headers, **kwargs):
        sent.update(method=method, url=url, headers=headers)
        return _Response()

    monkeypatch.setattr(mcp_server.httpx, "request", fake_request)
    monkeypatch.setenv("LOGISTICS_API_BASE_URL", "http://logistics.test")
    monkeypatch.setenv("LOGISTICS_API_TOKEN", "internal-test-token")
    assert mcp_server._call("GET", "/shipments") == '{"data": []}'
    assert sent == {
        "method": "GET",
        "url": "http://logistics.test/shipments",
        "headers": {"Authorization": "Bearer internal-test-token"},
    }

    monkeypatch.delenv("LOGISTICS_API_TOKEN")
    mcp_server._call("GET", "/shipments")
    assert sent["headers"] == {}
