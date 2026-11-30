"""Frozen dataclasses shared by the accounting module. Amounts are int cents."""
from __future__ import annotations

from dataclasses import dataclass
from typing import Optional, Tuple


@dataclass(frozen=True)
class InvoiceLine:
    product_id: str
    quantity: int
    net_minor: int
    vat_rate_percent: int
    vat_minor: int
    gross_minor: int
    # Week 8 (contract 0.3.0): what the line was priced from, so the invoice shows the pack
    # price (step f) and the promotion discount (step k). Defaults keep old callers working.
    # Net orders fill the *_net_minor pair, VAT-inclusive orders (prices_include_vat) the
    # *_gross_minor pair; the other pair is None.
    unit_price_net_minor: Optional[int] = None
    discount_net_minor: Optional[int] = None
    packaging_unit: Optional[str] = None   # e.g. "pack-4"; the product variant's code
    promotion_id: Optional[str] = None     # from Marketing, when the discount is a promotion
    unit_price_gross_minor: Optional[int] = None
    discount_gross_minor: Optional[int] = None
    # Contract 0.4.0: Marketplace seller lines. The rate comes with the order (checkout reads
    # it from the seller); commission = line gross (after discount) * bp / 10000, half up.
    seller_id: Optional[str] = None
    commission_basis_points: Optional[int] = None
    commission_minor: Optional[int] = None
    description: Optional[str] = None      # 0.5.0: what was sold, e.g. "Cotton T-shirt (M, navy)" or "Shipping"


@dataclass(frozen=True)
class SellerPayout:
    """Contract 0.4.0: what one Marketplace seller earns from one invoice."""
    seller_id: str
    gross_minor: int         # sum of the seller's line gross amounts (what the customer paid)
    commission_minor: int    # the shop's commission, sum of the line commissions
    payout_minor: int        # gross_minor - commission_minor


@dataclass(frozen=True)
class Invoice:
    invoice_id: str
    order_id: str
    currency: str
    net_total_minor: int
    vat_total_minor: int
    gross_total_minor: int
    lines: Tuple[InvoiceLine, ...]
    discount_total_minor: int = 0          # week 8: sum of the line discounts, in the order's price basis
    prices_include_vat: bool = False       # week 8: the order's prices and discounts include VAT
    seller_payouts: Tuple[SellerPayout, ...] = ()  # 0.4.0: one entry per Marketplace seller, sorted by seller_id


# ---- Task 1 (credit notes): new models ----

@dataclass(frozen=True)
class CreditNoteLine:
    product_id: str
    quantity: int            # units returned in THIS credit note
    net_minor: int           # positive
    vat_rate_percent: int    # same rate as the original invoice line
    vat_minor: int           # positive
    gross_minor: int         # net_minor + vat_minor


@dataclass(frozen=True)
class CreditNote:
    credit_note_id: str      # "CN-<invoice number>-<n>", e.g. "CN-1042-1"
    invoice_id: str
    order_id: str
    return_id: str           # "RET-..." from Logistics
    currency: str
    net_total_minor: int
    vat_total_minor: int
    gross_total_minor: int
    lines: Tuple[CreditNoteLine, ...]
