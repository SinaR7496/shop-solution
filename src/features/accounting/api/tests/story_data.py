"""The demo story's Accounting data (specs/story-week8/spec.md), in one place for the API tests,
the system tests (tests/system/), the UI test and the agent scenarios (scenarios/).

Prices are VAT-inclusive cents, the shared shop's convention (Marketplace contract 3.0.0:
"1999 = EUR 19.99, VAT included"), so orders carry prices_include_vat: true.
M1 = 59.90 EUR and 10 % = 5.99 EUR come from the shared fixture (docs/superpowers/plans/
2026-11-28-shared-shop-integration.md and Marketing #23's story test). The battery prices and
the IDs are Accounting's proposal until the catalog owner confirms them; change them only here.
"""
CUSTOMER_ID = "CUS-STORY-1"
M1_GROSS = 5_990          # wireless mouse M1, 59.90 EUR incl. VAT (VAT 956, net 5034)
PACK4_GROSS = 500         # AA battery, pack of 4, 5.00 EUR incl. VAT (not 4 x 1.50); VAT 80, net 420
SINGLE_BATTERY_GROSS = 150  # AA battery, single, 1.50 EUR incl. VAT
PROMOTION_ID = "PROMO-M1-10"  # stand-in: Marketing's real promotion IDs are cuids
PROMOTION_DISCOUNT = 599  # 10 % of 59.90, rounded half up per line, as Marketing's validate returns it

STEP_F_ORDER = "ORD-200001"     # Storefront O-200001: M1 + pack of 4 batteries
STEP_K_ORDER = "ORD-200002"     # Storefront O-200002: second M1 with the promotion
STEP_L_STOREFRONT_ORDER = "O-200003"  # failed purchase: never reaches Accounting

STEP_F_GROSS = 6_490      # 5990 + 500; VAT 956 + 80 = 1036; net 5454
STEP_K_GROSS = 5_391      # 5990 - 599; VAT 861; net 4530
STORY_PAID_TOTAL = STEP_F_GROSS + STEP_K_GROSS  # 11_881 = 118.81 EUR


def m1_item(**overrides) -> dict:
    item = {"product_id": "M1", "seller_id": "SEL-SHOP", "quantity": 1,
            "unit_price_gross_minor": M1_GROSS, "discount_gross_minor": 0, "vat_category": "standard"}
    item.update(overrides)
    return item


def pack4_item(**overrides) -> dict:
    item = {"product_id": "BAT-AA", "seller_id": "SEL-SHOP", "quantity": 1, "packaging_unit": "pack-4",
            "unit_price_gross_minor": PACK4_GROSS, "discount_gross_minor": 0, "vat_category": "standard"}
    item.update(overrides)
    return item


def _order(order_id: str, items: list) -> dict:
    number = order_id[len("ORD-"):]
    return {"order_id": order_id, "storefront_order_id": f"O-{number}", "customer_id": CUSTOMER_ID,
            "currency": "EUR", "prices_include_vat": True, "items": items}


def step_f_order() -> dict:
    """What Storefront sends when the customer buys the M1 and a pack of 4 batteries (step f)."""
    return _order(STEP_F_ORDER, [m1_item(), pack4_item()])


def step_k_order() -> dict:
    """The second M1 with Marketing's 10 % promotion (step k)."""
    return _order(STEP_K_ORDER, [m1_item(discount_gross_minor=PROMOTION_DISCOUNT, promotion_id=PROMOTION_ID)])


def payment(order: dict, gross: int) -> dict:
    return {"payment_id": "PAY-" + order["order_id"][len("ORD-"):], "amount_minor": gross, "currency": "EUR"}
