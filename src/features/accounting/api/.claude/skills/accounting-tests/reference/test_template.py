"""Copy-paste template for accounting tests. Lives outside tests/, so pytest does not collect it."""
import pytest


def make_item(**overrides):
    item = {
        "product_id": "PRD-1",
        "seller_id": "SEL-1",
        "quantity": 1,
        "unit_price_net_minor": 10_000,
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


# normal case:      def test_<what>_<expected>(): ...
# half-cent case:   value with an exact .5 cent -> must round up
# error case:
# @pytest.mark.parametrize("overrides", [{"quantity": 0}, {"quantity": 1.5}])
# def test_<what>_invalid_input_raises_value_error(overrides):
#     with pytest.raises(ValueError):
#         ...