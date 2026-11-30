"""Week 8 rules for the demo story (specs/story-week8/spec.md): packaging units and promotions
on invoice lines. Expected numbers from .claude/skills/accounting-tests/scripts/expected.py."""
import pytest

from accounting.invoices import create_invoice


def make_item(**overrides):
    item = {
        "product_id": "M1",
        "seller_id": "SEL-1",
        "quantity": 1,
        "unit_price_net_minor": 2_100,
        "discount_net_minor": 0,
        "vat_category": "standard",
    }
    item.update(overrides)
    return item


def make_order(*items, **overrides):
    order = {
        "order_id": "ORD-200001",
        "customer_id": "CUS-STORY-1",
        "currency": "EUR",
        "items": list(items) or [make_item()],
    }
    order.update(overrides)
    return order


def pack_of_4(**overrides):
    return make_item(product_id="BAT-AA", packaging_unit="pack-4", unit_price_net_minor=420, **overrides)


# ------------------------------------------------------------------ packaging units (step f)
def test_pack_line_uses_pack_price_not_four_single_prices():
    # W8-1: expected.py percent 420 19 -> 80
    line = create_invoice(make_order(pack_of_4())).lines[0]
    assert (line.net_minor, line.vat_minor, line.gross_minor) == (420, 80, 500)
    assert line.packaging_unit == "pack-4"
    assert line.unit_price_net_minor == 420


def test_two_packs_are_two_times_the_pack_price():
    # W8-1: quantity counts packs; expected.py percent 840 19 -> 160 (159.6 rounds up)
    line = create_invoice(make_order(pack_of_4(quantity=2))).lines[0]
    assert (line.quantity, line.net_minor, line.vat_minor, line.gross_minor) == (2, 840, 160, 1_000)


def test_step_f_order_totals():
    # W8-1, W8-5: M1 (2100 net, VAT 399) + pack of 4 (420 net, VAT 80)
    invoice = create_invoice(make_order(make_item(), pack_of_4()))
    assert (invoice.net_total_minor, invoice.vat_total_minor, invoice.gross_total_minor) == (2_520, 479, 2_999)
    assert invoice.discount_total_minor == 0


def test_line_without_packaging_unit_has_none():
    # W8-1: older orders keep working; the line says it was not a packaging unit
    line = create_invoice(make_order()).lines[0]
    assert line.packaging_unit is None and line.promotion_id is None


# ------------------------------------------------------------------ promotions (step k)
def test_promotion_discount_is_on_the_line_and_reduces_vat():
    # W8-3: expected.py percent 1890 19 -> 359
    invoice = create_invoice(make_order(make_item(discount_net_minor=210, promotion_id="PROMO-M1-10"),
                                        order_id="ORD-200002"))
    line = invoice.lines[0]
    assert (line.net_minor, line.vat_minor, line.gross_minor) == (1_890, 359, 2_249)
    assert (line.discount_net_minor, line.promotion_id) == (210, "PROMO-M1-10")
    assert invoice.discount_total_minor == 210


def test_promotion_line_vat_half_cent_rounds_up():
    # W8-3 half-cent case: net 2100 - 2050 = 50, VAT 9.5 -> 10 (expected.py percent 50 19)
    line = create_invoice(make_order(make_item(discount_net_minor=2_050, promotion_id="PROMO-X"))).lines[0]
    assert (line.net_minor, line.vat_minor, line.gross_minor) == (50, 10, 60)


def test_discount_total_is_sum_of_line_discounts():
    # W8-5: 210 + 100 (a discount without promotion stays allowed)
    invoice = create_invoice(make_order(make_item(discount_net_minor=210, promotion_id="PROMO-M1-10"),
                                        pack_of_4(discount_net_minor=100)))
    assert invoice.discount_total_minor == 310


@pytest.mark.parametrize("overrides", [
    {"packaging_unit": ""},                      # W8-2: empty
    {"packaging_unit": "pack 4"},                # W8-2: space
    {"packaging_unit": "-pack"},                 # W8-2: must start with a letter or digit
    {"packaging_unit": "p" * 33},                # W8-2: too long
    {"packaging_unit": 4},                       # W8-2: not a string
    {"promotion_id": "PROMO M1", "discount_net_minor": 210},   # W8-2
    {"promotion_id": "P" * 65, "discount_net_minor": 210},     # W8-2
    {"promotion_id": "PROMO-M1-10"},             # W8-4: promotion without discount
    {"promotion_id": "PROMO-M1-10", "discount_net_minor": 0},  # W8-4
])
def test_invalid_packaging_unit_or_promotion_raises_value_error(overrides):
    with pytest.raises(ValueError):
        create_invoice(make_order(make_item(**overrides)))


def test_check_example_still_true():
    # MODULE.md check example: 10_000 - 1_000 discount, standard -> 9_000 / 1_710 / 10_710
    invoice = create_invoice(make_order(make_item(unit_price_net_minor=10_000, discount_net_minor=1_000)))
    assert (invoice.net_total_minor, invoice.vat_total_minor, invoice.gross_total_minor) == (9_000, 1_710, 10_710)


# ------------------------------------------------------------------ VAT-inclusive orders (the story's real prices)
def gross_item(**overrides):
    item = {"product_id": "M1", "seller_id": "SEL-1", "quantity": 1,
            "unit_price_gross_minor": 5_990, "vat_category": "standard"}
    item.update(overrides)
    return item


def gross_order(*items, **overrides):
    return make_order(*(items or [gross_item()]), prices_include_vat=True, **overrides)


def test_gross_price_vat_is_extracted_and_rounds_down():
    # W8-13: expected.py share 5990 19 119 -> 956 (956.39 rounds down); net = 5990 - 956
    invoice = create_invoice(gross_order())
    line = invoice.lines[0]
    assert (line.gross_minor, line.vat_minor, line.net_minor) == (5_990, 956, 5_034)
    assert (line.unit_price_gross_minor, line.unit_price_net_minor) == (5_990, None)
    assert invoice.prices_include_vat is True


def test_gross_price_vat_rounds_up():
    # W8-13: expected.py share 1000 19 119 -> 160 (159.66 rounds up). An exact half cent cannot occur
    # when 19 % or 7 % VAT is extracted from whole cents, so up and down are the two cases.
    line = create_invoice(gross_order(gross_item(unit_price_gross_minor=1_000))).lines[0]
    assert (line.gross_minor, line.vat_minor, line.net_minor) == (1_000, 160, 840)


def test_gross_reduced_rate():
    # W8-13: expected.py share 535 7 107 -> 35
    line = create_invoice(gross_order(gross_item(unit_price_gross_minor=535, vat_category="reduced"))).lines[0]
    assert (line.vat_rate_percent, line.vat_minor, line.net_minor) == (7, 35, 500)


def test_step_f_gross_totals():
    # W8-13, W8-1: M1 5990 (VAT 956) + pack of 4 500 (VAT 80, expected.py share 500 19 119)
    invoice = create_invoice(gross_order(gross_item(),
                                         gross_item(product_id="BAT-AA", packaging_unit="pack-4",
                                                    unit_price_gross_minor=500)))
    assert (invoice.gross_total_minor, invoice.vat_total_minor, invoice.net_total_minor) == (6_490, 1_036, 5_454)


def test_step_k_gross_promotion_discount():
    # W8-13, W8-3: Marketing's 10 % of 59.90 = 5.99 (599); 5391 gross, VAT share 5391 19 119 -> 861
    invoice = create_invoice(gross_order(gross_item(discount_gross_minor=599, promotion_id="PROMO-M1-10"),
                                         order_id="ORD-200002"))
    line = invoice.lines[0]
    assert (line.gross_minor, line.vat_minor, line.net_minor) == (5_391, 861, 4_530)
    assert (line.discount_gross_minor, line.discount_net_minor, line.promotion_id) == (599, None, "PROMO-M1-10")
    assert invoice.discount_total_minor == 599


@pytest.mark.parametrize("order", [
    gross_order(gross_item(unit_price_net_minor=5_034)),                            # W8-14: net field in a gross order
    make_order(make_item(unit_price_gross_minor=5_990)),                            # W8-14: gross field in a net order
    gross_order({"product_id": "M1", "quantity": 1, "vat_category": "standard"}),  # W8-14: no gross price
    gross_order(gross_item(discount_gross_minor=6_000)),                            # discount above the line
    gross_order(gross_item(promotion_id="PROMO-M1-10")),                            # W8-4 in a gross order
    make_order(prices_include_vat="yes"),                                           # W8-14: not a boolean
])
def test_mixed_or_invalid_price_basis_raises_value_error(order):
    with pytest.raises(ValueError):
        create_invoice(order)
