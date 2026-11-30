"""Contract 0.4.0: the open decisions Accounting takes itself (docs/session8/decisions.md,
specs/story-week8/spec.md W8-16 to W8-18). Expected numbers from
.claude/skills/accounting-tests/scripts/expected.py, never from float or round()."""
import importlib.util
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from accounting.invoices import create_invoice

REPO = Path(__file__).resolve().parent.parent
CUID = "cm4x0k2a90000abcd1234efgh"   # shape of an ID from the shared Prisma schema (cuid)


def make_item(**overrides):
    item = {
        "product_id": "M1",
        "quantity": 1,
        "unit_price_gross_minor": 10_000,
        "discount_gross_minor": 0,
        "vat_category": "standard",
    }
    item.update(overrides)
    return item


def make_order(*items, **overrides):
    order = {
        "order_id": "ORD-300001",
        "customer_id": "CUS-1",
        "currency": "EUR",
        "prices_include_vat": True,
        "items": list(items) or [make_item()],
    }
    order.update(overrides)
    return order


def seller_item(seller_id="SEL-1", bp=1_500, **overrides):
    return make_item(seller_id=seller_id, commission_basis_points=bp, **overrides)


# ------------------------------------------------------------------ W8-16: canonical order IDs
def test_canonical_order_id_gets_invoice_inv_plus_that_id():
    # W8-16
    invoice = create_invoice(make_order(order_id=CUID))
    assert (invoice.order_id, invoice.invoice_id) == (CUID, "INV-" + CUID)


def test_ord_order_id_keeps_its_invoice_number():
    # W8-16: ORD-300001 -> INV-300001, unchanged since 0.1.0
    assert create_invoice(make_order()).invoice_id == "INV-300001"


@pytest.mark.parametrize("order_id", [
    "PAY-0081",                          # another module's ID
    "INV-300001",
    "ORD-",                              # prefix without number
    "Cm4x0k2a90000abcd1234efgh",         # cuids are lowercase
    "cm4x0k2a",                          # too short for a cuid
    "cm4x0k2a90000abcd1234efgh-1",       # not a cuid character
    300001,
    None,
])
def test_invalid_order_id_raises_value_error(order_id):
    # W8-16
    with pytest.raises(ValueError):
        create_invoice(make_order(order_id=order_id))


# ------------------------------------------------------------------ W8-17: binding VAT
def test_checkout_tax_equal_to_invoice_vat_is_accepted():
    # W8-17: story step k, 5990 - 599 = 5391 gross, VAT 5391 * 19 / 119 = 860.75 -> 861
    item = make_item(unit_price_gross_minor=5_990, discount_gross_minor=599, tax_minor=861)
    assert create_invoice(make_order(item)).lines[0].vat_minor == 861


def test_checkout_tax_half_cent_must_be_rounded_up():
    # W8-17: net 50 at 19 % = 9.5 -> 10 (expected.py percent 50 19); checkout's 9 is rejected
    net = dict(unit_price_net_minor=50, discount_net_minor=0)
    item = {k: v for k, v in make_item().items() if "gross" not in k}
    assert create_invoice(make_order({**item, **net, "tax_minor": 10}, prices_include_vat=False)).vat_total_minor == 10
    with pytest.raises(ValueError, match="binding"):
        create_invoice(make_order({**item, **net, "tax_minor": 9}, prices_include_vat=False))


def test_checkout_tax_computed_before_discount_is_rejected():
    # W8-17: VAT of the undiscounted 5990 is 956; the invoice taxes the 5391 actually paid
    item = make_item(unit_price_gross_minor=5_990, discount_gross_minor=599, tax_minor=956)
    with pytest.raises(ValueError, match="differs from the invoice VAT 861"):
        create_invoice(make_order(item))


@pytest.mark.parametrize("tax_minor", [-1, 8.61, "861", True])
def test_invalid_tax_minor_raises_value_error(tax_minor):
    # W8-17
    with pytest.raises(ValueError):
        create_invoice(make_order(make_item(tax_minor=tax_minor)))


# ------------------------------------------------------------------ W8-18: commission
def test_commission_whole_numbers():
    # W8-18: 10000 * 1500 / 10000 = 1500; payout 8500
    invoice = create_invoice(make_order(seller_item()))
    line = invoice.lines[0]
    assert (line.seller_id, line.commission_basis_points, line.commission_minor) == ("SEL-1", 1_500, 1_500)
    payout = invoice.seller_payouts[0]
    assert (payout.seller_id, payout.gross_minor, payout.commission_minor, payout.payout_minor) == \
        ("SEL-1", 10_000, 1_500, 8_500)


def test_commission_half_cent_rounds_up():
    # W8-18: expected.py share 1004 1250 10000 -> 126 (125.5 rounds up)
    line = create_invoice(make_order(seller_item(bp=1_250, unit_price_gross_minor=1_004))).lines[0]
    assert line.commission_minor == 126


def test_commission_is_on_the_gross_after_discount():
    # W8-18: 5990 - 599 = 5391; expected.py share 5391 1200 10000 -> 647
    item = seller_item(bp=1_200, unit_price_gross_minor=5_990, discount_gross_minor=599)
    assert create_invoice(make_order(item)).lines[0].commission_minor == 647


def test_commission_in_net_order_uses_line_gross():
    # W8-18: net 2100 + VAT 399 (expected.py percent 2100 19) = 2499; share 2499 1000 10000 -> 250
    item = {"product_id": "M1", "quantity": 1, "unit_price_net_minor": 2_100, "vat_category": "standard",
            "seller_id": "SEL-1", "commission_basis_points": 1_000}
    line = create_invoice(make_order(item, prices_include_vat=False)).lines[0]
    assert (line.gross_minor, line.commission_minor) == (2_499, 250)


def test_payouts_are_summed_per_seller_and_skip_shop_lines():
    # W8-18: two lines of SEL-2, one of SEL-1, one shop line without seller
    invoice = create_invoice(make_order(
        seller_item("SEL-2", 1_000, product_id="A"),
        make_item(product_id="SHOP"),
        seller_item("SEL-1", 1_500, product_id="B"),
        seller_item("SEL-2", 1_000, product_id="C", quantity=2),
    ))
    assert [(p.seller_id, p.gross_minor, p.commission_minor, p.payout_minor) for p in invoice.seller_payouts] == [
        ("SEL-1", 10_000, 1_500, 8_500),
        ("SEL-2", 30_000, 3_000, 27_000),
    ]
    assert invoice.lines[1].commission_minor is None


def test_seller_line_without_rate_has_no_commission():
    # W8-18: as in 0.3.0, seller_id alone computes nothing
    invoice = create_invoice(make_order(make_item(seller_id="SEL-1")))
    assert (invoice.lines[0].commission_minor, invoice.seller_payouts) == (None, ())


@pytest.mark.parametrize("overrides", [
    {"commission_basis_points": 1_000},                       # rate without seller
    {"seller_id": "SEL-1", "commission_basis_points": -1},
    {"seller_id": "SEL-1", "commission_basis_points": 10_001},
    {"seller_id": "SEL-1", "commission_basis_points": 12.5},
    {"seller_id": "SEL-1", "commission_basis_points": True},
    {"seller_id": "SEL 1", "commission_basis_points": 1_000},  # space is not allowed
])
def test_invalid_commission_raises_value_error(overrides):
    # W8-18
    with pytest.raises(ValueError):
        create_invoice(make_order(make_item(**overrides)))


# ------------------------------------------------------------------ through the API
def _load(name: str, path: Path):
    if name in sys.modules:
        return sys.modules[name]
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    sys.modules[name] = module
    spec.loader.exec_module(module)
    return module


@pytest.fixture
def client(monkeypatch):
    api = _load("erp_accounting_api", REPO / "stufe4" / "erp_accounting_api.py")
    monkeypatch.delenv("ACCOUNTING_AUTH_MODE", raising=False)
    api.reset_store(seed=False)
    return TestClient(api.app)


def test_api_canonical_order_id_create_filter_and_storefront_id(client):
    # W8-16, W8-7
    created = client.post("/invoices", json=make_order(seller_item(), order_id=CUID))
    assert created.status_code == 201, created.text
    body = created.json()
    assert (body["invoice_id"], body["storefront_order_id"]) == ("INV-" + CUID, CUID)
    assert body["seller_payouts"] == [
        {"seller_id": "SEL-1", "gross_minor": 10_000, "commission_minor": 1_500, "payout_minor": 8_500}]
    listed = client.get("/invoices", params={"order_id": CUID}).json()["invoices"]
    assert [i["invoice_id"] for i in listed] == ["INV-" + CUID]
    assert client.post("/invoices", json=make_order(order_id=CUID)).status_code == 409


def test_api_tax_mismatch_is_422_and_creates_nothing(client):
    # W8-17
    r = client.post("/invoices", json=make_order(make_item(tax_minor=1)))
    assert r.status_code == 422 and r.json()["error"]["code"] == "VALIDATION_ERROR"
    assert client.get("/invoices").json() == {"invoices": []}
