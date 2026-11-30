"""Accounting module: issue a credit note from a Logistics return event.

Rules (see specs/credit-notes/spec.md and MODULE.md):
- A credit note reverses part of an invoice for returned items only.
- net_minor per line: pro-rated from the original invoice line (handles discounts correctly).
- VAT per returned line at the same rate as the original line, rounded ROUND_HALF_UP.
- Totals = sum of lines. Invalid input raises ValueError.
- credit_note_id = "CN-<invoice_number>-<sequence>", e.g. "CN-1042-1".
"""
from __future__ import annotations

from decimal import ROUND_HALF_UP, Decimal

from .models import CreditNote, CreditNoteLine
from .invoices import percent_of_minor


def _find_invoice_line(invoice_lines: tuple, product_id: str):
    """Return the matching invoice line, or raise ValueError if not found."""
    for line in invoice_lines:
        if line.product_id == product_id:
            return line
    raise ValueError(f"product_id {product_id!r} is not on the invoice")


def _require_positive_int(value: object, name: str) -> int:
    """Raise ValueError if value is not an int >= 1 (rejects bool and float)."""
    if isinstance(value, bool) or not isinstance(value, int):
        raise ValueError(f"{name} must be an int, got {value!r}")
    if value < 1:
        raise ValueError(f"{name} must be >= 1, got {value}")
    return value


def issue_credit_note(
    return_event: dict,
    invoice,            # accounting.models.Invoice
    sequence: int = 1,
) -> CreditNote:
    """Create a credit note from a Logistics return event against an original invoice.

    Args:
        return_event: dict from Logistics with keys:
            return_id (str, starts with "RET-"),
            order_id  (str, must match invoice.order_id),
            currency  (str, must match invoice.currency),
            items     (list of {product_id, quantity_returned})
        invoice:  the original Invoice dataclass this credit note reverses.
        sequence: 1-based counter when the same invoice has multiple credit notes.

    Returns:
        A frozen CreditNote dataclass.

    Raises:
        ValueError: for any invalid input (wrong prefix, mismatch, unknown product, bad quantity).
    """
    # ── Validate top-level fields ──────────────────────────────────────────────
    return_id = return_event.get("return_id")
    if not isinstance(return_id, str) or not return_id.startswith("RET-"):
        raise ValueError(f"return_id must start with 'RET-', got {return_id!r}")

    order_id = return_event.get("order_id")
    if order_id != invoice.order_id:
        raise ValueError(
            f"return_event.order_id {order_id!r} does not match invoice.order_id {invoice.order_id!r}"
        )

    currency = return_event.get("currency")
    if currency != invoice.currency:
        raise ValueError(f"currency mismatch: return_event has {currency!r}, invoice has {invoice.currency!r}")

    returned_items = return_event.get("items")
    if not returned_items:
        raise ValueError("return_event has no items")

    # ── Build one CreditNoteLine per returned item ────────────────────────────
    lines = []
    for item in returned_items:
        product_id = item.get("product_id")
        if not isinstance(product_id, str):
            raise ValueError(f"product_id must be a str, got {product_id!r}")

        qty_returned = _require_positive_int(item.get("quantity_returned"), "quantity_returned")

        # Look up the original invoice line (raises ValueError if not found)
        inv_line = _find_invoice_line(invoice.lines, product_id)

        if qty_returned > inv_line.quantity:
            raise ValueError(
                f"quantity_returned ({qty_returned}) exceeds original quantity "
                f"({inv_line.quantity}) for product_id {product_id!r}"
            )

        # Pro-rate the net from the invoice line.
        # inv_line.net_minor already includes the discount from the original order.
        # We credit the same proportion of what the customer actually paid.
        net_minor = int(
            (Decimal(inv_line.net_minor) * Decimal(qty_returned) / Decimal(inv_line.quantity))
            .quantize(Decimal("1"), rounding=ROUND_HALF_UP)
        )
        vat_minor = percent_of_minor(net_minor, inv_line.vat_rate_percent)

        lines.append(CreditNoteLine(
            product_id=product_id,
            quantity=qty_returned,
            net_minor=net_minor,
            vat_rate_percent=inv_line.vat_rate_percent,
            vat_minor=vat_minor,
            gross_minor=net_minor + vat_minor,
        ))

    lines_tuple = tuple(lines)
    net_total = sum(line.net_minor for line in lines_tuple)
    vat_total = sum(line.vat_minor for line in lines_tuple)

    # Build the ID: CN-<invoice_number>-<sequence>
    inv_number = invoice.invoice_id[len("INV-"):]   # strips the "INV-" prefix
    credit_note_id = f"CN-{inv_number}-{sequence}"

    return CreditNote(
        credit_note_id=credit_note_id,
        invoice_id=invoice.invoice_id,
        order_id=invoice.order_id,
        return_id=return_id,
        currency=invoice.currency,
        net_total_minor=net_total,
        vat_total_minor=vat_total,
        gross_total_minor=net_total + vat_total,
        lines=lines_tuple,
    )
