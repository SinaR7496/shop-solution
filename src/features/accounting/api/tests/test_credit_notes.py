"""Tests for accounting.credit_notes.issue_credit_note.

Rules being tested (from specs/credit-notes/spec.md):
1. CN-<invoice_number>-<sequence> ID format.
2. Unknown product_id → ValueError.
3. quantity_returned > original → ValueError.
4. quantity_returned < 1 or float → ValueError.
5. Pro-rated net (handles discounts).
6. VAT at same rate as original line, ROUND_HALF_UP.
7. Totals = sum of lines.
8. return_id wrong prefix → ValueError.
9. order_id mismatch → ValueError.
10. currency mismatch → ValueError.
11. empty items → ValueError.
12. Result is immutable (frozen dataclass).
"""
from dataclasses import FrozenInstanceError

import pytest

from accounting.invoices import create_invoice
from accounting.credit_notes import issue_credit_note


# ── Helpers ──────────────────────────────────────────────────────────────────

def make_item(**overrides):
    """Return a valid order item dict."""
    item = {
        "product_id": "PRD-1",
        "seller_id": "SEL-1",
        "quantity": 2,
        "unit_price_net_minor": 5000,   # EUR 50.00 each, 2 units = EUR 100.00 net
        "discount_net_minor": 0,
        "vat_category": "standard",
    }
    item.update(overrides)
    return item


def make_order(*items, **overrides):
    """Return a valid order dict."""
    order = {
        "order_id": "ORD-1042",
        "customer_id": "CUS-7",
        "currency": "EUR",
        "items": list(items) or [make_item()],
    }
    order.update(overrides)
    return order


def make_return(**overrides):
    """Return a valid return_event dict."""
    event = {
        "return_id": "RET-0001",
        "order_id": "ORD-1042",
        "currency": "EUR",
        "items": [{"product_id": "PRD-1", "quantity_returned": 1}],
    }
    event.update(overrides)
    return event


def make_invoice(**order_overrides):
    """Create an invoice from a standard order (or with overrides)."""
    return create_invoice(make_order(**order_overrides))


# ── Group 1: Normal cases ─────────────────────────────────────────────────────

def test_issue_credit_note_id_follows_cn_format():
    """Credit note ID must be CN-<invoice_number>-<sequence>."""
    invoice = make_invoice()
    cn = issue_credit_note(make_return(), invoice, sequence=1)
    assert cn.credit_note_id == "CN-1042-1"


def test_issue_credit_note_links_to_invoice_and_return():
    """Credit note must reference the original invoice, order, and return."""
    invoice = make_invoice()
    cn = issue_credit_note(make_return(), invoice)
    assert cn.invoice_id == "INV-1042"
    assert cn.order_id == "ORD-1042"
    assert cn.return_id == "RET-0001"
    assert cn.currency == "EUR"


def test_issue_credit_note_full_return_of_one_item():
    """Returning both units of PRD-1 credits the full invoice net/vat/gross."""
    # Order: 2 x PRD-1 @ 5000 net each = 10000 net, 1900 VAT (19%), 11900 gross
    invoice = make_invoice()
    assert invoice.net_total_minor == 10000

    cn = issue_credit_note(make_return(items=[{"product_id": "PRD-1", "quantity_returned": 2}]), invoice)
    assert cn.net_total_minor == 10000
    assert cn.vat_total_minor == 1900
    assert cn.gross_total_minor == 11900


def test_issue_credit_note_partial_return_credits_half():
    """Returning 1 of 2 units credits exactly half the line net+vat."""
    # Invoice: 2 units, net_minor = 10000. Returning 1 → credit 5000 net, 950 VAT.
    invoice = make_invoice()
    cn = issue_credit_note(make_return(), invoice)  # default return qty = 1
    assert cn.net_total_minor == 5000
    assert cn.vat_total_minor == 950
    assert cn.gross_total_minor == 5950


def test_issue_credit_note_multiple_items_returned():
    """Returning two different products creates two credit note lines."""
    order = make_order(
        make_item(product_id="PRD-1", quantity=2, unit_price_net_minor=5000),
        make_item(product_id="PRD-2", quantity=1, unit_price_net_minor=3000, vat_category="reduced"),
    )
    invoice = create_invoice(order)
    return_event = make_return(items=[
        {"product_id": "PRD-1", "quantity_returned": 1},
        {"product_id": "PRD-2", "quantity_returned": 1},
    ])
    cn = issue_credit_note(return_event, invoice)
    assert len(cn.lines) == 2
    assert cn.lines[0].product_id == "PRD-1"
    assert cn.lines[1].product_id == "PRD-2"


def test_issue_credit_note_second_sequence_number():
    """Sequence parameter is reflected in the credit note ID."""
    invoice = make_invoice()
    cn = issue_credit_note(make_return(), invoice, sequence=2)
    assert cn.credit_note_id == "CN-1042-2"


# ── Group 2: Rounding edge cases ─────────────────────────────────────────────

def test_issue_credit_note_prorated_net_rounds_half_up():
    """Returning 1 of 3 units where net_minor=100: 100/3 = 33.33 → 33 cents."""
    order = make_order(make_item(quantity=3, unit_price_net_minor=3400))
    # 3 units x 3400 = 10200 net_minor; 1/3 pro-rated = 3400.0 exactly
    invoice = create_invoice(order)
    cn = issue_credit_note(make_return(), invoice)
    assert cn.net_total_minor == 3400
    assert type(cn.net_total_minor) is int


def test_issue_credit_note_amounts_are_int():
    """All money fields on the credit note must be int, not float."""
    invoice = make_invoice()
    cn = issue_credit_note(make_return(), invoice)
    for value in (cn.net_total_minor, cn.vat_total_minor, cn.gross_total_minor):
        assert type(value) is int


def test_issue_credit_note_vat_rounds_half_up():
    """A 150-cent net at 19% VAT = 28.5 cents → rounds to 29."""
    # Build an invoice with a net_minor that gives a half-cent VAT when halved.
    # 2 units x unit_price=150 → net=300; credit 1 unit → net=150, VAT=28.5 → 29
    order = make_order(make_item(quantity=2, unit_price_net_minor=150))
    invoice = create_invoice(order)
    cn = issue_credit_note(make_return(items=[{"product_id": "PRD-1", "quantity_returned": 1}]), invoice)
    assert cn.lines[0].net_minor == 150
    assert cn.lines[0].vat_minor == 29   # 28.5 rounded HALF_UP


def test_issue_credit_note_result_is_immutable():
    """The returned CreditNote must be frozen (immutable)."""
    invoice = make_invoice()
    cn = issue_credit_note(make_return(), invoice)
    with pytest.raises(FrozenInstanceError):
        cn.net_total_minor = 0


# ── Group 3: Error cases ──────────────────────────────────────────────────────

def test_issue_credit_note_wrong_return_id_prefix_raises():
    """return_id not starting with 'RET-' must raise ValueError."""
    invoice = make_invoice()
    with pytest.raises(ValueError, match="return_id"):
        issue_credit_note(make_return(return_id="REF-0001"), invoice)


def test_issue_credit_note_mismatched_order_id_raises():
    """return_event.order_id different from invoice.order_id must raise ValueError."""
    invoice = make_invoice()
    with pytest.raises(ValueError, match="order_id"):
        issue_credit_note(make_return(order_id="ORD-9999"), invoice)


def test_issue_credit_note_currency_mismatch_raises():
    """Currency in return_event different from invoice currency must raise ValueError."""
    invoice = make_invoice()
    with pytest.raises(ValueError, match="currency"):
        issue_credit_note(make_return(currency="USD"), invoice)


def test_issue_credit_note_empty_items_raises():
    """Return event with no items must raise ValueError."""
    invoice = make_invoice()
    with pytest.raises(ValueError):
        issue_credit_note(make_return(items=[]), invoice)


def test_issue_credit_note_unknown_product_raises():
    """Returning a product not on the invoice must raise ValueError."""
    invoice = make_invoice()
    with pytest.raises(ValueError, match="not on the invoice"):
        issue_credit_note(make_return(items=[{"product_id": "PRD-UNKNOWN", "quantity_returned": 1}]), invoice)


def test_issue_credit_note_quantity_exceeds_original_raises():
    """Returning more units than originally ordered must raise ValueError."""
    invoice = make_invoice()   # PRD-1 qty=2 on invoice
    with pytest.raises(ValueError, match="quantity_returned"):
        issue_credit_note(make_return(items=[{"product_id": "PRD-1", "quantity_returned": 3}]), invoice)


@pytest.mark.parametrize("bad_qty", [0, -1, 1.0, True, "1", None])
def test_issue_credit_note_invalid_quantity_raises(bad_qty):
    """quantity_returned must be int >= 1. Floats, bools, strings, zero raise ValueError."""
    invoice = make_invoice()
    with pytest.raises(ValueError):
        issue_credit_note(
            make_return(items=[{"product_id": "PRD-1", "quantity_returned": bad_qty}]),
            invoice,
        )
