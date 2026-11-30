"""The Accounting -> Logistics flow through our API (docs/session7/flow.md, AC-n).

Two kinds of tests:
- API level with a scripted Logistics client: every answer Logistics can give (201, 409,
  422, 401, down) and what our API does with it.
- End to end over real HTTP: our API with the real LogisticsClient against a stand-in
  Logistics server on a free port (stufe6/fake_logistics_api.py). The same flow against
  THEIR running API is tests/contract/test_flow_e2e_live.py.
"""
import importlib.util
import socket
import sys
import threading
import time
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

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
logistics_client = sys.modules["logistics_client"]
fake_logistics = _load("fake_logistics_api", REPO / "stufe6" / "fake_logistics_api.py")

ADDRESS = {"recipient_name": "Lea Hoffmann", "street": "Hauptstr. 5", "postal_code": "94469",
           "city": "Deggendorf", "country": "DE"}


def make_order(order_id="ORD-200001", **overrides):
    order = {"order_id": order_id, "customer_id": "CUS-7", "currency": "EUR",
             "items": [{"product_id": "P-100", "quantity": 1, "unit_price_net_minor": 10_000,
                        "discount_net_minor": 1_000, "vat_category": "standard"}],
             "shipping_address": dict(ADDRESS), "shipping_method": "STANDARD"}
    order.update(overrides)
    return order


class ScriptedLogistics:
    """Answers with the next (status, body) from a list and records every request body."""

    def __init__(self, *answers):
        self.answers = list(answers)
        self.requests = []

    def create_shipment(self, body):
        self.requests.append(body)
        return self.answers.pop(0) if self.answers else (0, None)


@pytest.fixture
def client():
    api.reset_store(seed=True)
    yield TestClient(api.app)
    api.set_logistics_client(logistics_client.LogisticsClient(base_url="http://127.0.0.1:9", token=""))


def use(fake):
    api.set_logistics_client(fake)
    return fake


def create_and_pay(client, order=None, payment_id="PAY-200001"):
    order = order or make_order()
    created = client.post("/invoices", json=order)
    assert created.status_code == 201, created.text
    invoice = created.json()
    return client.post(f"/invoices/{invoice['invoice_id']}/payments", json={
        "payment_id": payment_id, "amount_minor": invoice["gross_total_minor"], "currency": "EUR"})


# AC-1: payment booked + Logistics 201 -> shipment created, shipmentId kept
def test_paid_order_gets_shipment(client):
    fake = use(ScriptedLogistics((201, {"shipmentId": "SHP-777"})))
    r = create_and_pay(client)
    assert r.status_code == 200
    inv = r.json()
    assert inv["payment_status"] == "paid"
    assert inv["shipment"] == {"status": "created", "shipment_id": "SHP-777", "last_error": None, "attempts": 1}
    assert client.get("/invoices/INV-200001").json()["shipment"]["shipment_id"] == "SHP-777"
    assert len(fake.requests) == 1


# AC-7: what we send
def test_shipment_request_body(client):
    fake = use(ScriptedLogistics((201, {"shipmentId": "SHP-1"})))
    create_and_pay(client, make_order(shipping_method="EXPRESS"))
    assert fake.requests == [{
        "orderId": "O-200001", "customerId": "CUS-7", "paymentStatus": "PAID",
        "shippingAddress": {"recipientName": "Lea Hoffmann", "street": "Hauptstr. 5",
                            "postalCode": "94469", "city": "Deggendorf", "country": "DE"},
        "shippingMethod": "EXPRESS", "paymentReference": "PAY-200001"}]


# Before payment nothing is sent
def test_open_invoice_is_awaiting_payment(client):
    fake = use(ScriptedLogistics())
    inv = client.post("/invoices", json=make_order()).json()
    assert inv["shipment"]["status"] == "awaiting_payment"
    assert inv["shipping_address"] == ADDRESS and inv["shipping_method"] == "STANDARD"
    assert fake.requests == []


# AC-2: Logistics down -> payment still booked, shipment pending, retried later
def test_logistics_down_keeps_payment_and_retries(client):
    fake = use(ScriptedLogistics((0, None), (201, {"shipmentId": "SHP-9"})))
    r = create_and_pay(client)
    assert r.status_code == 200 and r.json()["payment_status"] == "paid"
    assert r.json()["shipment"]["status"] == "pending"
    assert r.json()["shipment"]["last_error"] == "Logistics not reachable; will retry"

    assert api.retry_pending_shipments() == 1  # what the background retry does
    shipment = client.get("/invoices/INV-200001").json()["shipment"]
    assert shipment == {"status": "created", "shipment_id": "SHP-9", "last_error": None, "attempts": 2}
    assert api.retry_pending_shipments() == 0
    assert len(fake.requests) == 2


def test_manual_retry_endpoint(client):
    use(ScriptedLogistics((503, None), (201, {"shipmentId": "SHP-3"})))
    create_and_pay(client)
    r = client.post("/invoices/INV-200001/shipment")
    assert r.status_code == 200 and r.json()["shipment"]["status"] == "created"


def test_manual_retry_while_still_down_stays_pending(client):
    use(ScriptedLogistics((0, None), (0, None)))
    create_and_pay(client)
    r = client.post("/invoices/INV-200001/shipment")
    assert r.status_code == 200
    assert r.json()["shipment"]["status"] == "pending" and r.json()["shipment"]["attempts"] == 2


def test_created_shipment_is_not_sent_again(client):
    fake = use(ScriptedLogistics((201, {"shipmentId": "SHP-1"})))
    create_and_pay(client)
    assert client.post("/invoices/INV-200001/shipment").json()["shipment"]["shipment_id"] == "SHP-1"
    assert len(fake.requests) == 1


# AC-3: 409 = already has a shipment = success (their body has no shipmentId)
def test_conflict_counts_as_created(client):
    use(ScriptedLogistics((409, {"error": {"code": "ORDER_ALREADY_HAS_SHIPMENT", "message": "exists"}})))
    shipment = create_and_pay(client).json()["shipment"]
    assert shipment["status"] == "created" and shipment["shipment_id"] is None


# AC-11: Logistics gets Storefront's order ID unchanged (same number as ours)
def test_storefront_order_id_is_sent(client):
    fake = use(ScriptedLogistics((201, {"shipmentId": "SHP-1"})))
    inv = create_and_pay(client, make_order(storefront_order_id="O-200001")).json()
    assert inv["storefront_order_id"] == "O-200001" and inv["order_id"] == "ORD-200001"
    assert fake.requests[0]["orderId"] == "O-200001"
    assert fake.requests[0]["paymentReference"] == "PAY-200001"


def test_storefront_order_id_with_other_number_is_refused(client):
    r = client.post("/invoices", json=make_order(storefront_order_id="O-999999"))
    assert r.status_code == 422 and "same number" in r.json()["detail"]
    r = client.post("/invoices", json=make_order(storefront_order_id="ORD-200001"))
    assert r.status_code == 422


# AC-4: 422 -> rejected, not retried automatically
def test_rejected_is_not_retried_automatically(client):
    fake = use(ScriptedLogistics((422, {"error": {"code": "VALIDATION_ERROR", "message": "postalCode invalid"}})))
    shipment = create_and_pay(client).json()["shipment"]
    assert shipment["status"] == "rejected" and "postalCode invalid" in shipment["last_error"]
    assert api.retry_pending_shipments() == 0 and len(fake.requests) == 1
    assert client.get("/invoices", params={"shipment_status": "rejected"}).json()["invoices"][0]["invoice_id"] \
        == "INV-200001"


# AC-10: our token refused -> rejected
def test_token_refused_is_rejected(client):
    use(ScriptedLogistics((401, {"detail": "invalid token"})))
    assert create_and_pay(client).json()["shipment"]["status"] == "rejected"


def test_client_bug_does_not_break_payment(client):
    class Broken:
        def create_shipment(self, body):
            raise RuntimeError("boom")
    use(Broken())
    r = create_and_pay(client)
    assert r.status_code == 200 and r.json()["shipment"]["status"] == "pending"


# AC-5: no shipping address -> Logistics is never called
def test_order_without_address_needs_no_shipment(client):
    fake = use(ScriptedLogistics())
    order = make_order()
    del order["shipping_address"], order["shipping_method"]
    r = create_and_pay(client, order)
    assert r.json()["shipment"]["status"] == "not_required" and fake.requests == []
    assert client.post("/invoices/INV-200001/shipment").status_code == 409


def test_shipment_request_for_open_invoice_is_conflict(client):
    client.post("/invoices", json=make_order())
    assert client.post("/invoices/INV-200001/shipment").status_code == 409
    assert client.post("/invoices/INV-999999/shipment").status_code == 404
    assert client.post("/invoices/ORD-200001/shipment").status_code == 422


# AC-8: invalid shipping data -> 422, no invoice
@pytest.mark.parametrize("bad", [
    make_order(shipping_method="express"),
    make_order(shipping_address={**ADDRESS, "country": "Germany"}),
    make_order(customer_id=None),
])
def test_invalid_shipping_is_refused(client, bad):
    r = client.post("/invoices", json=bad)
    assert r.status_code == 422 and r.json()["detail"]
    assert client.get("/invoices/INV-200001").status_code == 404


# AC-6: paid orders without shipment
def test_list_paid_orders_without_shipment(client):
    use(ScriptedLogistics((201, {"shipmentId": "SHP-1"}), (0, None)))
    create_and_pay(client, make_order("ORD-200001"), "PAY-1")
    create_and_pay(client, make_order("ORD-200002"), "PAY-2")
    r = client.get("/invoices", params={"payment_status": "paid", "shipment_status": "pending"})
    assert [i["invoice_id"] for i in r.json()["invoices"]] == ["INV-200002"]
    assert client.get("/invoices", params={"shipment_status": "lost"}).status_code == 422


def test_flow_demo_data(client):
    api.reset_store(seed=True, flow_demo=True)
    summary = {i["invoice_id"]: (i["payment_status"], i["shipment_status"])
               for i in client.get("/invoices").json()["invoices"]}
    assert summary["INV-100001"] == ("open", "awaiting_payment")
    assert summary["INV-100002"] == ("paid", "pending")
    assert summary["INV-100004"] == ("paid", "pending")
    assert summary["INV-1001"] == ("paid", "not_required")


# ---------------------------------------------------------------- end to end over real HTTP
def _free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


@pytest.fixture
def logistics_server():
    """The stand-in Logistics API on a free port, in a thread."""
    import uvicorn
    fake_logistics.reset()
    port = _free_port()
    server = uvicorn.Server(uvicorn.Config(fake_logistics.app, host="127.0.0.1", port=port, log_level="warning"))
    thread = threading.Thread(target=server.run, daemon=True)
    thread.start()
    deadline = time.time() + 10
    while not server.started and time.time() < deadline:
        time.sleep(0.02)
    yield f"http://127.0.0.1:{port}"
    server.should_exit = True
    thread.join(timeout=5)


# AC-1 + AC-2 end to end: pay -> real HTTP call -> shipment exists in "Logistics"
def test_end_to_end_over_http(client, logistics_server):
    api.set_logistics_client(logistics_client.LogisticsClient(base_url=logistics_server,
                                                              token=fake_logistics.TOKEN, timeout_s=3))
    inv = create_and_pay(client).json()
    assert inv["shipment"]["status"] == "created"
    shipment_id = inv["shipment"]["shipment_id"]
    assert fake_logistics.SHIPMENTS[shipment_id]["orderId"] == "O-200001"  # Storefront's ID
    assert fake_logistics.SHIPMENTS[shipment_id]["paymentReference"] == "PAY-200001"


def test_end_to_end_logistics_down_then_up(client, logistics_server):
    down = logistics_client.LogisticsClient(base_url=f"http://127.0.0.1:{_free_port()}", token="x", timeout_s=1)
    api.set_logistics_client(down)
    assert create_and_pay(client).json()["shipment"]["status"] == "pending"
    api.set_logistics_client(logistics_client.LogisticsClient(base_url=logistics_server,
                                                              token=fake_logistics.TOKEN))
    api.retry_pending_shipments()
    assert client.get("/invoices/INV-200001").json()["shipment"]["status"] == "created"


def test_end_to_end_wrong_token_is_rejected(client, logistics_server):
    api.set_logistics_client(logistics_client.LogisticsClient(base_url=logistics_server, token="wrong"))
    shipment = create_and_pay(client).json()["shipment"]
    assert shipment["status"] == "rejected" and "401" in shipment["last_error"]
    assert fake_logistics.SHIPMENTS == {}


def test_client_repr_hides_token():
    c = logistics_client.LogisticsClient(base_url="http://x", token="super-secret-value")
    assert "super-secret-value" not in repr(c)
