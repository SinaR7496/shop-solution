"""Contract 0.5.0: Storefront sends the paid order (docs/session8/decisions.md, decision 8;
specs/story-week8/spec.md W8-19 to W8-21). One POST /invoices creates the invoice and books
the confirmed payment. Expected numbers from .claude/skills/accounting-tests/scripts/expected.py
`share <gross> 19 119` (Marketing's M1: 5990 gross, 10 % off = 599, line 5391 -> VAT 861;
shipping 499 -> VAT 80; per line 941, whereas VAT on the 5890 total would be 940)."""
import importlib.util
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from accounting.invoices import create_invoice, is_payment_id

REPO = Path(__file__).resolve().parent.parent
ORDER_CUID = "cm4x0k2a90000abcd1234efgh"
PAYMENT_CUID = "cm4x0k2a90001abcd1234wxyz"


def make_item(**overrides):
    item = {
        "product_id": "line-1",
        "description": "Merino jumper (M)",
        "quantity": 1,
        "unit_price_gross_minor": 5_990,
        "discount_gross_minor": 599,
        "promotion_id": "PROMO-10",
        "vat_category": "standard",
    }
    item.update(overrides)
    return item


def shipping_item(gross=499):
    return {"product_id": "shipping", "description": "Shipping (STANDARD)", "quantity": 1,
            "unit_price_gross_minor": gross, "vat_category": "standard"}


def make_payment(**overrides):
    payment = {"payment_id": PAYMENT_CUID, "amount_minor": 5_890, "currency": "EUR",
               "provider": "card-test", "provider_reference": "ch_test_1",
               "confirmed_at": "2026-11-30T10:15:00Z"}
    payment.update(overrides)
    return payment


def make_order(*items, **overrides):
    order = {
        "order_id": ORDER_CUID,
        "customer_id": "cm4x0k2a90002abcd1234cust",
        "currency": "EUR",
        "prices_include_vat": True,
        "items": list(items) or [make_item(), shipping_item()],
    }
    order.update(overrides)
    return order


def _load(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    sys.modules[name] = module
    spec.loader.exec_module(module)
    return module


@pytest.fixture
def api(monkeypatch):
    module = _load("erp_accounting_api", REPO / "stufe4" / "erp_accounting_api.py")
    monkeypatch.delenv("ACCOUNTING_AUTH_MODE", raising=False)
    module.reset_store(seed=False)
    return module


@pytest.fixture
def client(api):
    return TestClient(api.app)


# ------------------------------------------------------------------ W8-19: description, payment IDs
def test_line_description_is_copied_to_the_invoice_line():
    # W8-19
    invoice = create_invoice(make_order())
    assert [line.description for line in invoice.lines] == ["Merino jumper (M)", "Shipping (STANDARD)"]


def test_line_without_description_stays_valid():
    # W8-19: description is optional, as in 0.4.0
    item = make_item()
    del item["description"]
    assert create_invoice(make_order(item)).lines[0].description is None


@pytest.mark.parametrize("description", ["", "   ", 42, "x" * 201])
def test_invalid_description_raises_value_error(description):
    # W8-19
    with pytest.raises(ValueError):
        create_invoice(make_order(make_item(description=description)))


@pytest.mark.parametrize("value, expected", [
    ("PAY-5001", True), (PAYMENT_CUID, True),
    ("PAY-", False), ("pay-5001", False), ("CM4X0K2A90001ABCD1234WXYZ", False), (5001, False), (None, False),
])
def test_payment_id_is_pay_or_cuid(value, expected):
    # W8-19
    assert is_payment_id(value) is expected


# ------------------------------------------------------------------ W8-20: paid order in one call
def test_paid_order_creates_a_paid_invoice_with_the_payment_reference(client):
    # W8-20: line 5990 - 599 = 5391 (VAT 861), shipping 499 (VAT 80), total 5890, VAT 941
    r = client.post("/invoices", json=make_order(payment=make_payment(),
                                                 totals={"tax_minor": 941, "gross_minor": 5_890}))
    assert r.status_code == 201, r.text
    body = r.json()
    assert (body["gross_total_minor"], body["vat_total_minor"], body["net_total_minor"]) == (5_890, 941, 4_949)
    assert body["payment_status"] == "paid"
    assert body["payments"] == [{
        "payment_id": PAYMENT_CUID, "amount_minor": 5_890, "currency": "EUR", "provider": "card-test",
        "provider_reference": "ch_test_1", "confirmed_at": "2026-11-30T10:15:00Z"}]
    assert body["shipment"]["status"] == "not_required"  # no shipping_address in this order


def test_paid_order_with_shipping_address_requests_the_shipment(api, client):
    # W8-20: payment booked in the same call -> the Logistics flow of session 7 starts
    sent = []

    class FakeLogistics:
        def create_shipment(self, body):
            sent.append(body)
            return 201, {"shipmentId": "SHP-1"}

    api.set_logistics_client(FakeLogistics())
    address = {"recipient_name": "Lea Hoffmann", "street": "Hauptstr. 5", "postal_code": "94469",
               "city": "Deggendorf", "country": "DE"}
    r = client.post("/invoices", json=make_order(payment=make_payment(), shipping_address=address))
    assert r.status_code == 201, r.text
    assert r.json()["shipment"]["status"] == "created"
    assert sent and sent[0]["orderId"] == ORDER_CUID and sent[0]["paymentReference"] == PAYMENT_CUID


def test_order_without_payment_stays_open_as_before(client):
    # W8-20: 0.4.0 behaviour unchanged
    r = client.post("/invoices", json=make_order())
    assert r.status_code == 201 and r.json()["payment_status"] == "open" and r.json()["payments"] == []


@pytest.mark.parametrize("payment, code", [
    (make_payment(amount_minor=5_889), 422),          # one cent short: totals must match exactly
    (make_payment(amount_minor=5_890.0), 422),         # float
    (make_payment(payment_id="P-1"), 422),
    (make_payment(currency="USD"), 422),
    (make_payment(provider=""), 422),
    (make_payment(confirmed_at="x" * 101), 422),
    ("PAY-1", 422),                                    # not an object
])
def test_wrong_payment_is_rejected_and_creates_nothing(client, payment, code):
    # W8-20
    r = client.post("/invoices", json=make_order(payment=payment))
    assert r.status_code == code, r.text
    assert r.json()["error"]["code"] == "VALIDATION_ERROR"
    assert client.get("/invoices").json() == {"invoices": []}


def test_same_payment_for_a_second_order_is_409_and_creates_nothing(client):
    # W8-20
    assert client.post("/invoices", json=make_order(payment=make_payment())).status_code == 201
    second = make_order(order_id="ORD-500002", payment=make_payment())
    r = client.post("/invoices", json=second)
    assert r.status_code == 409, r.text
    assert len(client.get("/invoices").json()["invoices"]) == 1


def test_same_paid_order_twice_is_409(client):
    # W8-20: Storefront retries after a timeout -> the invoice exists already
    assert client.post("/invoices", json=make_order(payment=make_payment())).status_code == 201
    assert client.post("/invoices", json=make_order(payment=make_payment())).status_code == 409


def test_cuid_payment_can_also_be_booked_later(client):
    # W8-19: POST /invoices/{id}/payments accepts the shared Payment.id too
    created = client.post("/invoices", json=make_order()).json()
    r = client.post(f"/invoices/{created['invoice_id']}/payments",
                    json={"payment_id": PAYMENT_CUID, "amount_minor": 5_890, "currency": "EUR"})
    assert r.status_code == 200, r.text
    assert r.json()["payment_status"] == "paid"


def test_later_payment_still_needs_its_currency(client):
    # unchanged since 0.1.0: POST .../payments requires currency
    created = client.post("/invoices", json=make_order()).json()
    r = client.post(f"/invoices/{created['invoice_id']}/payments",
                    json={"payment_id": "PAY-1", "amount_minor": 5_890})
    assert r.status_code == 422


# ------------------------------------------------------------------ W8-21: totals are checked
def test_totals_rounding_case_matches_the_rounded_line(client):
    # W8-21: expected.py share 1004 19 119 -> 160 (160.30.. rounded half up). An exact half cent
    # cannot occur for VAT-inclusive 19 % or 7 % on whole cents (see accounting/invoices.py).
    items = [make_item(unit_price_gross_minor=1_004, discount_gross_minor=0, promotion_id=None)]
    assert client.post("/invoices", json=make_order(*items, totals={"tax_minor": 160, "gross_minor": 1_004})
                       ).status_code == 201


@pytest.mark.parametrize("totals", [
    {"tax_minor": 940},                 # VAT summed on the order total instead of per line
    {"gross_minor": 5_891},
    {"tax_minor": "941"},
    {"tax_minor": 941.0},
    {"net_minor": 4_949},               # unknown field
    [941, 5_890],
])
def test_wrong_totals_are_rejected_and_create_nothing(client, totals):
    # W8-21
    r = client.post("/invoices", json=make_order(totals=totals, payment=make_payment()))
    assert r.status_code == 422, r.text
    assert client.get("/invoices").json() == {"invoices": []}


# ------------------------------------------------------------------ service token for the shared app
@pytest.fixture
def token_client(api, monkeypatch):
    monkeypatch.setenv("ACCOUNTING_AUTH_MODE", "token")
    monkeypatch.setenv("ACCOUNTING_API_TOKEN", "test-service-token")
    return TestClient(api.app)


@pytest.mark.parametrize("headers", [{}, {"Authorization": "Bearer wrong"}, {"Authorization": "test-service-token"},
                                     {"Authorization": "Bearer "}])
def test_token_mode_rejects_missing_or_wrong_token(token_client, headers):
    r = token_client.get("/invoices", headers=headers)
    assert r.status_code == 401 and r.json()["error"]["code"] == "UNAUTHENTICATED"


def test_token_mode_accepts_the_service_token_and_keeps_health_public(token_client):
    assert token_client.get("/invoices", headers={"Authorization": "Bearer test-service-token"}).status_code == 200
    assert token_client.get("/health").status_code == 200


def test_token_mode_without_configured_token_rejects_everything(api, monkeypatch):
    monkeypatch.setenv("ACCOUNTING_AUTH_MODE", "token")
    monkeypatch.delenv("ACCOUNTING_API_TOKEN", raising=False)
    r = TestClient(api.app).get("/invoices", headers={"Authorization": "Bearer "})
    assert r.status_code == 401
