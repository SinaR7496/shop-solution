"""Week 8 API tests (specs/story-week8/spec.md, contract 0.3.0): reset, payments on the invoice,
customer and order filters, step o, and the shared login (negative cases included).

The login tests run our API against a stand-in Admin & Identity server over real HTTP
(stufe6/fake_identity_api.py); the real one is checked in tests/contract/test_identity_contract.py.
"""
import importlib.util
import socket
import sys
import threading
import time
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from tests import story_data as story

REPO = Path(__file__).resolve().parent.parent


def _load(name: str, path: Path):
    if name in sys.modules:
        return sys.modules[name]
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    sys.modules[name] = module
    spec.loader.exec_module(module)
    return module


api = _load("erp_accounting_api", REPO / "stufe4" / "erp_accounting_api.py")
identity_client = sys.modules["identity_client"]
fake_identity = _load("fake_identity_api", REPO / "stufe6" / "fake_identity_api.py")


class NoLogistics:
    """Story orders carry no shipping address, so Logistics must never be called."""
    def create_shipment(self, body):
        raise AssertionError("Logistics must not be called for orders without shipping address")


@pytest.fixture
def client(monkeypatch):
    monkeypatch.delenv("ACCOUNTING_AUTH_MODE", raising=False)
    monkeypatch.setenv("ACCOUNTING_ENABLE_RESET", "1")
    api.set_logistics_client(NoLogistics())
    api.reset_store(seed=False)
    return TestClient(api.app)


def create_and_pay(client, order: dict, gross: int) -> dict:
    created = client.post("/invoices", json=order)
    assert created.status_code == 201, created.text
    paid = client.post(f"/invoices/{created.json()['invoice_id']}/payments", json=story.payment(order, gross))
    assert paid.status_code == 200, paid.text
    return paid.json()


# ------------------------------------------------------------------ reset (W8-8)
@pytest.mark.parametrize("body, dataset, count", [
    (None, "empty", 0),
    ({"dataset": "empty"}, "empty", 0),
    ({"dataset": "demo"}, "demo", 3),
    ({"dataset": "flow-demo"}, "flow-demo", 8),
])
def test_reset_loads_exactly_the_dataset(client, body, dataset, count):
    # W8-8
    create_and_pay(client, story.step_f_order(), story.STEP_F_GROSS)
    r = client.post("/reset", json=body) if body is not None else client.post("/reset")
    assert r.status_code == 200
    assert r.json() == {"dataset": dataset, "invoice_count": count}
    assert len(client.get("/invoices").json()["invoices"]) == count


def test_reset_unknown_dataset_is_422(client):
    # W8-8
    assert client.post("/reset", json={"dataset": "everything"}).status_code == 422


def test_reset_disabled_is_404_and_keeps_data(client, monkeypatch):
    # W8-8: a system without ACCOUNTING_ENABLE_RESET=1 never loses data through /reset
    create_and_pay(client, story.step_f_order(), story.STEP_F_GROSS)
    monkeypatch.delenv("ACCOUNTING_ENABLE_RESET")
    assert client.post("/reset").status_code == 404
    assert len(client.get("/invoices").json()["invoices"]) == 1


def test_health_answers_without_data(client):
    r = client.get("/health")
    assert r.status_code == 200 and r.json() == {"status": "ok", "version": "0.5.0"}


# ------------------------------------------------------------------ invoice fields (W8-1, W8-3, W8-6)
def test_invoice_lines_show_pack_price_and_promotion(client):
    # W8-1, W8-3
    f = client.post("/invoices", json=story.step_f_order()).json()
    k = client.post("/invoices", json=story.step_k_order()).json()
    pack = next(line for line in f["lines"] if line["product_id"] == "BAT-AA")
    assert (pack["packaging_unit"], pack["unit_price_gross_minor"], pack["gross_minor"]) == ("pack-4", 500, 500)
    assert pack["unit_price_net_minor"] is None  # a VAT-inclusive order fills only the gross pair
    assert f["gross_total_minor"] == story.STEP_F_GROSS and f["discount_total_minor"] == 0
    assert f["prices_include_vat"] is True
    line = k["lines"][0]
    assert (line["promotion_id"], line["discount_gross_minor"], line["gross_minor"]) == ("PROMO-M1-10", 599, 5_391)
    assert k["gross_total_minor"] == story.STEP_K_GROSS and k["discount_total_minor"] == 599


def test_payment_is_listed_on_the_invoice(client):
    # W8-6
    created = client.post("/invoices", json=story.step_f_order()).json()
    assert created["payments"] == []
    paid = create_and_pay(client, story.step_k_order(), story.STEP_K_GROSS)
    assert paid["payments"] == [{"payment_id": "PAY-200002", "amount_minor": 5_391, "currency": "EUR"}]


def test_promotion_without_discount_is_422_and_creates_nothing(client):
    # W8-4
    order = story.step_k_order()
    order["items"][0]["discount_gross_minor"] = 0
    assert client.post("/invoices", json=order).status_code == 422
    assert client.get("/invoices").json()["invoices"] == []


# ------------------------------------------------------------------ filters (W8-7)
def test_filter_by_customer(client):
    # W8-7
    create_and_pay(client, story.step_f_order(), story.STEP_F_GROSS)
    other = {**story.step_k_order(), "customer_id": "CUS-OTHER"}
    client.post("/invoices", json=other)
    listed = client.get("/invoices", params={"customer_id": story.CUSTOMER_ID}).json()["invoices"]
    assert [i["invoice_id"] for i in listed] == ["INV-200001"]
    assert listed[0]["customer_id"] == story.CUSTOMER_ID


@pytest.mark.parametrize("order_id", ["ORD-200001", "O-200001"])
def test_filter_by_our_or_storefront_order_id(client, order_id):
    # W8-7
    client.post("/invoices", json=story.step_f_order())
    listed = client.get("/invoices", params={"order_id": order_id}).json()["invoices"]
    assert [i["invoice_id"] for i in listed] == ["INV-200001"]


def test_filter_by_order_without_invoice_is_empty(client):
    # W8-7, step l: the failed purchase has no invoice
    client.post("/invoices", json=story.step_f_order())
    assert client.get("/invoices", params={"order_id": story.STEP_L_STOREFRONT_ORDER}).json() == {"invoices": []}


@pytest.mark.parametrize("order_id", ["200001", "INV-200001", "M-1"])
def test_filter_by_order_with_wrong_prefix_is_422(client, order_id):
    # W8-7
    assert client.get("/invoices", params={"order_id": order_id}).status_code == 422


# ------------------------------------------------------------------ step o (W8-11)
def test_step_o_two_invoices_one_with_discount_none_for_failed_purchase(client):
    # W8-11: setup acts as Storefront for steps f and k; step l never reaches Accounting
    client.post("/reset")
    create_and_pay(client, story.step_f_order(), story.STEP_F_GROSS)
    create_and_pay(client, story.step_k_order(), story.STEP_K_GROSS)

    listed = client.get("/invoices", params={"customer_id": story.CUSTOMER_ID}).json()["invoices"]
    assert sorted(i["invoice_id"] for i in listed) == ["INV-200001", "INV-200002"]
    assert all(i["payment_status"] == "paid" for i in listed)
    assert {i["invoice_id"]: i["discount_total_minor"] for i in listed} == {"INV-200001": 0, "INV-200002": 599}
    assert sum(i["gross_total_minor"] for i in listed) == story.STORY_PAID_TOTAL  # 118.81 EUR
    for invoice_id, gross in (("INV-200001", 6_490), ("INV-200002", 5_391)):
        payments = client.get(f"/invoices/{invoice_id}").json()["payments"]
        assert [(p["amount_minor"], p["currency"]) for p in payments] == [(gross, "EUR")]
    assert client.get("/invoices", params={"order_id": story.STEP_L_STOREFRONT_ORDER}).json()["invoices"] == []


# ------------------------------------------------------------------ one login (W8-9, W8-10)
def _free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


@pytest.fixture(scope="module")
def identity_server():
    import uvicorn
    port = _free_port()
    server = uvicorn.Server(uvicorn.Config(fake_identity.app, host="127.0.0.1", port=port, log_level="warning"))
    thread = threading.Thread(target=server.run, daemon=True)
    thread.start()
    deadline = time.time() + 10
    while not server.started and time.time() < deadline:
        time.sleep(0.02)
    yield f"http://127.0.0.1:{port}"
    server.should_exit = True
    thread.join(timeout=5)


@pytest.fixture
def secured(client, monkeypatch, identity_server):
    monkeypatch.setenv("ACCOUNTING_AUTH_MODE", "identity")
    monkeypatch.setenv("ADMIN_IDENTITY_API_URL", identity_server)
    fake_identity.CHECKS.clear()
    return client


def test_login_off_needs_no_session(client):
    # W8-10
    assert client.get("/invoices").status_code == 200


@pytest.mark.parametrize("method, path", [
    ("GET", "/invoices"), ("GET", "/invoices/INV-1"), ("POST", "/invoices"),
    ("POST", "/invoices/INV-1/payments"), ("POST", "/invoices/INV-1/shipment"),
    ("POST", "/invoices/INV-1/credit-notes"),
])
def test_no_session_is_401_on_every_invoice_operation(secured, method, path):
    # W8-9: negative case "no login session"
    r = secured.request(method, path, json={} if method == "POST" else None)
    assert r.status_code == 401
    assert "sign in" in r.json()["detail"]


def test_unknown_session_is_401(secured):
    # W8-9: Identity answers 401 for a session it does not know
    secured.cookies.set("erp_access_token", "expired-session")
    assert secured.get("/invoices").status_code == 401


def test_session_without_permission_is_403(secured):
    # W8-9: a customer may not read Accounting's invoices
    secured.cookies.set("erp_access_token", "customer-session")
    assert secured.get("/invoices").status_code == 403


def test_read_only_session_may_read_but_not_write(secured):
    # W8-9: GET asks invoices:read, POST asks invoices:write
    headers = {"Authorization": "Bearer reader-session"}
    assert secured.get("/invoices", headers=headers).status_code == 200
    assert secured.post("/invoices", json=story.step_f_order(), headers=headers).status_code == 403
    assert fake_identity.CHECKS == [("reader-session", "accounting:invoices:read"),
                                    ("reader-session", "accounting:invoices:write")]
    assert api.STORE.invoices == {}  # the refused POST created nothing


@pytest.mark.parametrize("how", ["cookie", "bearer"])
def test_staff_session_works_as_cookie_or_bearer(secured, how):
    # W8-9: the browser sends the cookie, the MCP server and services send Bearer
    if how == "cookie":
        secured.cookies.set("erp_access_token", "staff-session")
        headers = {}
    else:
        headers = {"Authorization": "Bearer staff-session"}
    paid = secured.post("/invoices", json=story.step_f_order(), headers=headers)
    assert paid.status_code == 201
    assert secured.get("/invoices/INV-200001", headers=headers).status_code == 200


def test_identity_down_is_503(secured, monkeypatch):
    # W8-9: the login cannot be checked -> 503, never "allowed"
    monkeypatch.setenv("ADMIN_IDENTITY_API_URL", f"http://127.0.0.1:{_free_port()}")
    assert secured.get("/invoices", headers={"Authorization": "Bearer staff-session"}).status_code == 503


@pytest.mark.parametrize("method, path", [("GET", "/health"), ("POST", "/reset"), ("GET", "/openapi.json")])
def test_health_reset_and_docs_need_no_session(secured, method, path):
    # W8-9
    assert secured.request(method, path).status_code == 200


def test_cors_preflight_needs_no_session(secured):
    # W8-9: the browser's preflight carries no cookie; it must not be refused
    r = secured.options("/invoices", headers={"Origin": "http://localhost:5500",
                                              "Access-Control-Request-Method": "GET"})
    assert r.status_code == 200


def test_permission_names_can_be_configured(secured, monkeypatch):
    # W8-9: the names are not agreed with Admin & Identity yet, so they come from the environment
    monkeypatch.setenv("ACCOUNTING_READ_PERMISSION", "invoices:read")
    assert secured.get("/invoices", headers={"Authorization": "Bearer staff-session"}).status_code == 403
    assert fake_identity.CHECKS[-1] == ("staff-session", "invoices:read")


@pytest.mark.parametrize("make_error, status, code", [
    (lambda c: c.get("/invoices/INV-999999"), 404, "NOT_FOUND"),
    (lambda c: c.post("/invoices", json={"order_id": "ORD-1"}), 422, "VALIDATION_ERROR"),
    (lambda c: (c.post("/invoices", json=story.step_f_order()), c.post("/invoices", json=story.step_f_order()))[1],
     409, "CONFLICT"),
])
def test_errors_carry_detail_and_the_shared_envelope(client, make_error, status, code):
    # W8-15: `detail` stays (0.1.0); `error: {code, message}` is the shared envelope (docs/authentication.md)
    r = make_error(client)
    assert r.status_code == status
    body = r.json()
    assert body["error"]["code"] == code and body["error"]["message"] == body["detail"]


def test_login_errors_carry_their_codes(secured, monkeypatch):
    # W8-15
    assert secured.get("/invoices").json()["error"]["code"] == "UNAUTHENTICATED"
    assert secured.get("/invoices", headers={"Authorization": "Bearer customer-session"}).json()["error"]["code"] \
        == "FORBIDDEN"
    monkeypatch.setenv("ADMIN_IDENTITY_API_URL", f"http://127.0.0.1:{_free_port()}")
    assert secured.get("/invoices", headers={"Authorization": "Bearer staff-session"}).json()["error"]["code"] \
        == "IDENTITY_UNAVAILABLE"


def test_session_token_is_never_in_the_answer(secured):
    secured.cookies.set("erp_access_token", "customer-session")
    assert "customer-session" not in secured.get("/invoices").text
