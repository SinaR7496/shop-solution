"""API tests for stufe4/erp_accounting_api.py (FastAPI TestClient, in-memory store)."""
import importlib.util
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

_path = Path(__file__).resolve().parent.parent / "stufe4" / "erp_accounting_api.py"
_spec = importlib.util.spec_from_file_location("erp_accounting_api", _path)
api = importlib.util.module_from_spec(_spec)
sys.modules["erp_accounting_api"] = api
_spec.loader.exec_module(api)

ORDER = {"order_id": "ORD-2001", "currency": "EUR", "items": [
    {"product_id": "P-100", "quantity": 2, "unit_price_net_minor": 1999, "vat_category": "standard"}]}


@pytest.fixture
def client():
    api.reset_store(seed=True)
    return TestClient(api.app)


def test_cors_browser_ui_on_other_port_is_allowed(client):
    # Exercise 06, "Before you start": the UI calls the API from another port, so CORS must be enabled.
    ui = {"Origin": "http://localhost:5500"}
    preflight = client.options("/invoices", headers={**ui, "Access-Control-Request-Method": "POST",
                                                    "Access-Control-Request-Headers": "content-type"})
    assert preflight.status_code == 200
    assert preflight.headers["access-control-allow-origin"] == "*"
    assert client.get("/invoices", headers=ui).headers["access-control-allow-origin"] == "*"


def test_openapi_is_served_from_yaml(client):
    spec = client.get("/openapi.json").json()
    ops = {op["operationId"] for path in spec["paths"].values() for op in path.values()}
    # 0.2.0 (session 7) added requestShipment; 0.3.0 (week 8) added getHealth and resetModule;
    # 0.4.0 (week 8) added fields only (canonical order IDs, tax_minor, commission), no operation.
    # 0.5.0 (week 8) added fields only (payment and totals on the order, description), no operation.
    # Additions only: every operation of 0.1.0 and 0.2.0 must still exist.
    assert ops == {"listInvoices", "createInvoice", "getInvoice", "recordPayment", "createCreditNote",
                   "requestShipment", "getHealth", "resetModule"}
    assert spec["info"]["version"] == "0.5.0"


def test_list_filter(client):
    ids = [i["invoice_id"] for i in client.get("/invoices", params={"payment_status": "open"}).json()["invoices"]]
    assert ids == ["INV-1002", "INV-1003"]
    assert client.get("/invoices", params={"payment_status": "late"}).status_code == 422


def test_create_invoice_and_duplicate(client):
    r = client.post("/invoices", json=ORDER)
    assert r.status_code == 201
    body = r.json()
    assert body["invoice_id"] == "INV-2001" and body["gross_total_minor"] == 3998 + 760
    assert body["payment_status"] == "open"
    assert client.post("/invoices", json=ORDER).status_code == 409


@pytest.mark.parametrize("bad", [
    {**ORDER, "order_id": "O-1"},
    {**ORDER, "items": []},
    {**ORDER, "items": [{**ORDER["items"][0], "vat_category": "zero"}]},
    {**ORDER, "items": ["not-an-object"]},
])
def test_create_invoice_invalid(client, bad):
    r = client.post("/invoices", json=bad)
    assert r.status_code == 422 and r.json()["detail"]


def test_get_invoice_errors(client):
    assert client.get("/invoices/INV-1001").json()["payment_status"] == "paid"
    assert client.get("/invoices/INV-2000").status_code == 404
    r = client.get("/invoices/ORD-1002")
    assert r.status_code == 422 and "order ID" in r.json()["detail"]


def test_payment_rules(client):
    gross = client.get("/invoices/INV-1002").json()["gross_total_minor"]
    pay = {"payment_id": "PAY-5001", "amount_minor": gross, "currency": "EUR"}
    assert client.post("/invoices/INV-1002/payments", json={**pay, "amount_minor": gross - 1}).status_code == 422
    r = client.post("/invoices/INV-1002/payments", json=pay)
    assert r.status_code == 200 and r.json()["payment_status"] == "paid"
    assert client.post("/invoices/INV-1002/payments", json={**pay, "payment_id": "PAY-5002"}).status_code == 409


def test_credit_notes(client):
    ret = {"return_id": "RET-9001", "order_id": "ORD-1001", "currency": "EUR",
           "items": [{"product_id": "P-100", "quantity_returned": 1}]}
    r = client.post("/invoices/INV-1001/credit-notes", json=ret)
    assert r.status_code == 201
    assert r.json()["credit_note_id"] == "CN-1001-1" and r.json()["gross_total_minor"] == 1999 + 380
    assert client.post("/invoices/INV-1001/credit-notes", json=ret).status_code == 409  # same return
    over = {**ret, "return_id": "RET-9002", "items": [{"product_id": "P-100", "quantity_returned": 2}]}
    assert client.post("/invoices/INV-1001/credit-notes", json=over).status_code == 409  # 1+2 > 2
    assert client.post("/invoices/INV-1001/credit-notes", json={**ret, "return_id": "RET-9003", "order_id": "ORD-9"}).status_code == 422
    assert client.post("/invoices/INV-2000/credit-notes", json=ret).status_code == 404
    assert [c["credit_note_id"] for c in client.get("/invoices/INV-1001").json()["credit_notes"]] == ["CN-1001-1"]
