from dataclasses import FrozenInstanceError

import pytest

from accounting.invoices import create_invoice, percent_of_minor


def make_item(**overrides):
    item = {
        "product_id": "PRD-1",
        "seller_id": "SEL-1",
        "quantity": 1,
        "unit_price_net_minor": 10000,
        "discount_net_minor": 0,
        "vat_category": "standard",
    }
    item.update(overrides)
    return item


def make_order(*items, **overrides):
    order = {
        "order_id": "ORD-1042",
        "customer_id": "CUS-7",
        "currency": "EUR",
        "items": list(items) or [make_item()],
    }
    order.update(overrides)
    return order


# ---------- normal cases ----------

def test_create_invoice_example_order_returns_expected_totals():
    # EUR 100.00 with EUR 10.00 discount, 19 % VAT -> 90.00 net, 17.10 VAT, 107.10 gross
    invoice = create_invoice(make_order(make_item(discount_net_minor=1000)))
    assert invoice.net_total_minor == 9000
    assert invoice.vat_total_minor == 1710
    assert invoice.gross_total_minor == 10710
    assert invoice.currency == "EUR"


def test_create_invoice_ids_link_order_and_invoice():
    invoice = create_invoice(make_order())
    assert invoice.order_id == "ORD-1042"
    assert invoice.invoice_id == "INV-1042"


def test_create_invoice_mixed_vat_rates_sums_lines():
    order = make_order(
        make_item(product_id="PRD-1", quantity=2, unit_price_net_minor=1000),               # 2000 net, 380 VAT
        make_item(product_id="PRD-2", unit_price_net_minor=1000, vat_category="reduced"),  # 1000 net, 70 VAT
    )
    invoice = create_invoice(order)
    assert [line.vat_rate_percent for line in invoice.lines] == [19, 7]
    assert [line.vat_minor for line in invoice.lines] == [380, 70]
    assert invoice.net_total_minor == 3000
    assert invoice.vat_total_minor == 450
    assert invoice.gross_total_minor == 3450


def test_create_invoice_discount_is_per_line_not_per_unit():
    invoice = create_invoice(make_order(make_item(quantity=3, unit_price_net_minor=1000, discount_net_minor=500)))
    assert invoice.lines[0].net_minor == 2500  # 3 * 1000 - 500, not 3 * (1000 - 500)


# ---------- half-cent / rounding cases ----------

@pytest.mark.parametrize(
    "amount_minor, percent, expected",
    [
        (150, 19, 29),  # 28.5 -> 29 (Python round() would give 28)
        (50, 7, 4),     # 3.5  -> 4
        (149, 19, 28),  # 28.31 -> 28
        (0, 19, 0),
    ],
)
def test_percent_of_minor_rounds_half_up(amount_minor, percent, expected):
    assert percent_of_minor(amount_minor, percent) == expected


def test_create_invoice_rounds_vat_per_line_not_on_total():
    # two lines of 150 cents: 29 + 29 = 58 (rounding the 300 total would give 57)
    order = make_order(
        make_item(product_id="PRD-1", unit_price_net_minor=150),
        make_item(product_id="PRD-2", unit_price_net_minor=150),
    )
    assert create_invoice(order).vat_total_minor == 58


def test_create_invoice_amounts_are_int_cents():
    invoice = create_invoice(make_order(make_item(unit_price_net_minor=150)))
    for value in (invoice.net_total_minor, invoice.vat_total_minor, invoice.gross_total_minor):
        assert type(value) is int


def test_create_invoice_result_is_immutable():
    invoice = create_invoice(make_order())
    with pytest.raises(FrozenInstanceError):
        invoice.gross_total_minor = 0


# ---------- error cases ----------

@pytest.mark.parametrize(
    "item_overrides",
    [
        {"vat_category": "luxury"},          # unknown vat_category
        {"quantity": 0},                     # quantity < 1
        {"unit_price_net_minor": -100},      # negative amount
        {"unit_price_net_minor": 10.0},      # float money
        {"discount_net_minor": 20000},       # discount > line amount
        {"currency": "USD"},                 # mixed currencies
    ],
)
def test_create_invoice_invalid_item_raises_value_error(item_overrides):
    with pytest.raises(ValueError):
        create_invoice(make_order(make_item(**item_overrides)))


@pytest.mark.parametrize(
    "order_overrides",
    [
        {"currency": "USD"},          # unsupported currency
        {"order_id": "PAY-0081"},     # wrong ID type (payment, not order)
        {"items": []},                # empty order
    ],
)
def test_create_invoice_invalid_order_raises_value_error(order_overrides):
    with pytest.raises(ValueError):
        create_invoice(make_order(**order_overrides))


def test_create_invoice_missing_field_raises_value_error():
    item = make_item()
    del item["vat_category"]
    with pytest.raises(ValueError):
        create_invoice(make_order(item))