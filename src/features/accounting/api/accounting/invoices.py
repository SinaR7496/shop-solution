"""Accounting module: create an invoice with German VAT from a Storefront order.

Rules (see MODULE.md):
- Money is int cents in *_minor fields plus an explicit currency. Never float.
- net_minor = unit_price_net_minor * quantity - discount_net_minor (discount per line).
- VAT per line on net_minor, rounded half up to whole cents (Decimal, ROUND_HALF_UP).
- Totals are the sum of the lines. Invalid input raises ValueError.
- VAT-inclusive orders (`prices_include_vat: true`, the shared shop's convention: Marketplace
  prices and Marketing discounts include VAT): gross per line = unit_price_gross_minor *
  quantity - discount_gross_minor; VAT = gross * rate / (100 + rate), rounded half up;
  net = gross - VAT. (An exact half cent cannot occur for 19 % or 7 % on whole cents.)
- Week 8 (specs/story-week8/spec.md): an item may name its packaging unit (the price is the
  unit's price, e.g. the pack of 4, never 4 x the single price; Accounting does not compute
  it) and the promotion its discount comes from. Both are copied onto the invoice line.
- Contract 0.4.0 (decisions Accounting could take itself, docs/session8/decisions.md):
  - Order IDs: our `ORD-...` or the shared database's generated ID (a cuid such as
    `cm4x0k2a90000abcd1234efgh`). A cuid order gets the invoice `INV-<cuid>`.
  - The invoice is the binding tax document. Checkout may send its own VAT per line
    (`tax_minor`); if it differs from Accounting's, the order is rejected (ValueError),
    so the customer never sees two different VAT amounts.
  - Marketplace commission: a line with `seller_id` may carry `commission_basis_points`
    (0..10000, the seller's rate at purchase); without the rate nothing is computed (as in 0.3.0). commission = line gross after discount
    * bp / 10000, rounded half up; payout = gross - commission, summed per seller.
- Contract 0.5.0 (Storefront sends the paid order, docs/session8/decisions.md): a line may
  carry a `description` (what was sold, at most 200 characters), and a payment ID is our
  `PAY-...` or the shared database's `Payment.id` (a cuid).
"""
from __future__ import annotations

import re
from decimal import ROUND_HALF_UP, Decimal
from typing import Optional

from .models import Invoice, InvoiceLine, SellerPayout

VAT_RATES_PERCENT = {"standard": 19, "reduced": 7}
SUPPORTED_CURRENCIES = {"EUR"}
PACKAGING_UNIT_PATTERN = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$")
PROMOTION_ID_PATTERN = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$")
SELLER_ID_PATTERN = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$")
# The shared Prisma schema generates IDs with cuid(): lowercase letter + lowercase letters/digits.
CANONICAL_ID_PATTERN = re.compile(r"^[a-z][a-z0-9]{23,31}$")


def is_order_id(value: object) -> bool:
    """Our ORD-123456 or a canonical (cuid) order ID from the shared database."""
    return isinstance(value, str) and (
        (value.startswith("ORD-") and len(value) > 4) or bool(CANONICAL_ID_PATTERN.match(value)))


def is_payment_id(value: object) -> bool:
    """Our PAY-5001 or a canonical (cuid) payment ID from the shared database (0.5.0)."""
    return isinstance(value, str) and (
        (value.startswith("PAY-") and len(value) > 4) or bool(CANONICAL_ID_PATTERN.match(value)))


MAX_DESCRIPTION_LENGTH = 200


def _optional_description(item: dict) -> Optional[str]:
    value = item.get("description")
    if value is None:
        return None
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"description must be a non-empty string, got {value!r}")
    value = value.strip()
    if len(value) > MAX_DESCRIPTION_LENGTH:
        raise ValueError(f"description is longer than {MAX_DESCRIPTION_LENGTH} characters")
    return value


def invoice_id_for(order_id: str) -> str:
    """ORD-1042 -> INV-1042 (as before); a canonical order ID -> INV-<that ID>."""
    return "INV-" + (order_id[len("ORD-"):] if order_id.startswith("ORD-") else order_id)


def basis_points_of_minor(amount_minor: int, basis_points: int) -> int:
    """amount * basis_points / 10000, rounded half up (1200 bp = 12 %)."""
    value = Decimal(amount_minor) * Decimal(basis_points) / Decimal(10000)
    return int(value.quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def _optional_code(item: dict, name: str, pattern: "re.Pattern[str]") -> Optional[str]:
    value = item.get(name)
    if value is None:
        return None
    if not isinstance(value, str) or not pattern.match(value):
        raise ValueError(f"{name} must be letters, digits, '-' or '_' (got {value!r})")
    return value


def percent_of_minor(amount_minor: int, percent: int) -> int:
    """Return percent of an amount in cents, rounded half up (never Python round())."""
    value = Decimal(amount_minor) * Decimal(percent) / Decimal(100)
    return int(value.quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def _require_int(value: object, name: str, minimum: int) -> int:
    # bool is a subclass of int, so exclude it explicitly; floats are rejected.
    if isinstance(value, bool) or not isinstance(value, int):
        raise ValueError(f"{name} must be an int, got {value!r}")
    if value < minimum:
        raise ValueError(f"{name} must be >= {minimum}, got {value}")
    return value


def vat_included_in_minor(gross_minor: int, percent: int) -> int:
    """VAT contained in a VAT-inclusive amount: gross * percent / (100 + percent), half up."""
    value = Decimal(gross_minor) * Decimal(percent) / Decimal(100 + percent)
    return int(value.quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def _build_line(item: dict, currency: str, prices_include_vat: bool = False) -> InvoiceLine:
    basis, other = ("gross", "net") if prices_include_vat else ("net", "gross")
    for wrong in (f"unit_price_{other}_minor", f"discount_{other}_minor"):
        if wrong in item:
            raise ValueError(f"{wrong} is not allowed when prices_include_vat is "
                             f"{str(prices_include_vat).lower()}; send unit_price_{basis}_minor")
    try:
        product_id = item["product_id"]
        quantity = _require_int(item["quantity"], "quantity", 1)
        unit_price = _require_int(item[f"unit_price_{basis}_minor"], f"unit_price_{basis}_minor", 0)
        discount = _require_int(item.get(f"discount_{basis}_minor", 0), f"discount_{basis}_minor", 0)
        vat_category = item["vat_category"]
    except KeyError as exc:
        raise ValueError(f"item is missing field {exc}") from exc

    if item.get("currency", currency) != currency:
        raise ValueError("mixed currencies in one order")
    if vat_category not in VAT_RATES_PERCENT:
        raise ValueError(f"unknown vat_category {vat_category!r}")

    packaging_unit = _optional_code(item, "packaging_unit", PACKAGING_UNIT_PATTERN)
    description = _optional_description(item)
    promotion_id = _optional_code(item, "promotion_id", PROMOTION_ID_PATTERN)

    line_amount = unit_price * quantity
    if discount > line_amount:
        raise ValueError(f"discount_{basis}_minor is larger than the line amount")
    if promotion_id is not None and discount == 0:
        raise ValueError(f"promotion_id {promotion_id!r} is set but discount_{basis}_minor is 0; "
                         "the promotion discount must be on the invoice")

    vat_rate_percent = VAT_RATES_PERCENT[vat_category]
    if prices_include_vat:
        gross_minor = line_amount - discount
        vat_minor = vat_included_in_minor(gross_minor, vat_rate_percent)
        net_minor = gross_minor - vat_minor
    else:
        net_minor = line_amount - discount
        vat_minor = percent_of_minor(net_minor, vat_rate_percent)
        gross_minor = net_minor + vat_minor

    # 0.4.0: the invoice is the binding tax document; checkout's own VAT must agree.
    if item.get("tax_minor") is not None:
        checkout_tax = _require_int(item["tax_minor"], "tax_minor", 0)
        if checkout_tax != vat_minor:
            raise ValueError(
                f"tax_minor {checkout_tax} for {product_id!r} differs from the invoice VAT {vat_minor} "
                f"({vat_rate_percent} % of the line after its discount, rounded half up per line); "
                "the invoice is binding, so checkout must show the same VAT")

    # 0.4.0: Marketplace commission (rate snapshot from checkout, per line).
    seller_id = _optional_code(item, "seller_id", SELLER_ID_PATTERN)
    commission_bp = item.get("commission_basis_points")
    if commission_bp is not None and seller_id is None:
        raise ValueError("commission_basis_points needs the seller_id it belongs to")
    commission_minor = None
    if commission_bp is not None:
        commission_bp = _require_int(commission_bp, "commission_basis_points", 0)
        if commission_bp > 10000:
            raise ValueError(f"commission_basis_points must be <= 10000 (100 %), got {commission_bp}")
        commission_minor = basis_points_of_minor(gross_minor, commission_bp)

    return InvoiceLine(
        product_id=product_id,
        quantity=quantity,
        net_minor=net_minor,
        vat_rate_percent=vat_rate_percent,
        vat_minor=vat_minor,
        gross_minor=gross_minor,
        unit_price_net_minor=None if prices_include_vat else unit_price,
        discount_net_minor=None if prices_include_vat else discount,
        packaging_unit=packaging_unit,
        promotion_id=promotion_id,
        unit_price_gross_minor=unit_price if prices_include_vat else None,
        discount_gross_minor=discount if prices_include_vat else None,
        seller_id=seller_id,
        commission_basis_points=commission_bp,
        commission_minor=commission_minor,
        description=description,
    )


def _seller_payouts(lines: "tuple[InvoiceLine, ...]") -> "tuple[SellerPayout, ...]":
    totals: dict = {}
    for line in lines:
        if line.commission_minor is None:  # shop's own line, or a seller line sent without its rate
            continue
        gross, commission = totals.get(line.seller_id, (0, 0))
        totals[line.seller_id] = (gross + line.gross_minor, commission + line.commission_minor)
    return tuple(SellerPayout(seller_id=s, gross_minor=g, commission_minor=c, payout_minor=g - c)
                 for s, (g, c) in sorted(totals.items()))


def create_invoice(order: dict) -> Invoice:
    """Create one invoice for one Storefront order."""
    order_id = order.get("order_id")
    if not is_order_id(order_id):
        raise ValueError(f"order_id must be our 'ORD-...' or the shared database's order ID (cuid), "
                         f"got {order_id!r}")

    currency = order.get("currency")
    if currency not in SUPPORTED_CURRENCIES:
        raise ValueError(f"unsupported currency {currency!r}")

    prices_include_vat = order.get("prices_include_vat", False)
    if not isinstance(prices_include_vat, bool):
        raise ValueError(f"prices_include_vat must be true or false, got {prices_include_vat!r}")

    items = order.get("items")
    if not items:
        raise ValueError("order has no items")

    lines = tuple(_build_line(item, currency, prices_include_vat) for item in items)
    net_total = sum(line.net_minor for line in lines)
    vat_total = sum(line.vat_minor for line in lines)

    return Invoice(
        invoice_id=invoice_id_for(order_id),
        order_id=order_id,
        currency=currency,
        net_total_minor=net_total,
        vat_total_minor=vat_total,
        gross_total_minor=net_total + vat_total,
        lines=lines,
        discount_total_minor=sum((line.discount_gross_minor if prices_include_vat else line.discount_net_minor)
                                 for line in lines),
        prices_include_vat=prices_include_vat,
        seller_payouts=_seller_payouts(lines),
    )
