"""Stock rules of the Logistics module (contract 1.4.0). Pure functions: no I/O, no clock, inputs are never mutated.

Stock is counted in single units: a pack of 4 batteries is quantity 4 of product AA (Storefront converts).
Lifecycle: reserve at checkout -> ship (first carrier handover, IN_TRANSIT) reduces onHand and reserved
together -> release gives the units back (cancelled checkout or shipment).
"""

from dataclasses import dataclass, replace
from typing import Mapping

HELD, SHIPPED, RELEASED = "HELD", "SHIPPED", "RELEASED"


class InsufficientStockError(Exception):
    def __init__(self, shortages: list[dict]):
        super().__init__("Not enough stock for: " + ", ".join(s["productId"] for s in shortages))
        self.shortages = shortages


class UnknownProductError(Exception):
    def __init__(self, product_id: str):
        super().__init__(f"No stock record for product {product_id}")
        self.product_id = product_id


class ReservationExistsError(Exception):
    def __init__(self, order_id: str):
        super().__init__(f"Order {order_id} already has a stock reservation")


class ReservationNotFoundError(Exception):
    def __init__(self, order_id: str):
        super().__init__(f"No stock reservation for order {order_id}")


class ReservationNotReleasableError(Exception):
    def __init__(self, order_id: str):
        super().__init__(f"The goods of order {order_id} already left the warehouse")


class StockBelowReservedError(Exception):
    def __init__(self, product_id: str, reserved: int):
        super().__init__(f"onHand of {product_id} cannot be below the {reserved} units reserved")


@dataclass(frozen=True)
class Reservation:
    order_id: str
    lines: tuple[tuple[str, int], ...]
    status: str = HELD


@dataclass(frozen=True)
class Ledger:
    on_hand: Mapping[str, int]
    reservations: Mapping[str, Reservation]


def story_ledger() -> Ledger:
    """The agreed example data of the demo story: M1 mouse 10 in stock, AA battery 50 single units."""
    return Ledger(on_hand={"M1": 10, "AA": 50}, reservations={})


def reserved(ledger: Ledger, product_id: str) -> int:
    return sum(
        qty
        for r in ledger.reservations.values()
        if r.status == HELD
        for pid, qty in r.lines
        if pid == product_id
    )


def level(ledger: Ledger, product_id: str) -> dict:
    if product_id not in ledger.on_hand:
        raise UnknownProductError(product_id)
    on_hand, held = ledger.on_hand[product_id], reserved(ledger, product_id)
    return {"productId": product_id, "onHand": on_hand, "reserved": held, "available": on_hand - held}


def levels(ledger: Ledger) -> list[dict]:
    return [level(ledger, pid) for pid in sorted(ledger.on_hand)]


def _merge(lines: list[tuple[str, int]]) -> tuple[tuple[str, int], ...]:
    total: dict[str, int] = {}
    for pid, qty in lines:
        total[pid] = total.get(pid, 0) + qty
    return tuple(total.items())


def reserve(ledger: Ledger, order_id: str, lines: list[tuple[str, int]]) -> Ledger:
    """All-or-nothing: if any line does not fit, nothing is reserved."""
    existing = ledger.reservations.get(order_id)
    if existing is not None and existing.status != RELEASED:
        raise ReservationExistsError(order_id)
    merged = _merge(lines)
    for pid, _ in merged:
        if pid not in ledger.on_hand:
            raise UnknownProductError(pid)
    shortages = [
        {"productId": pid, "requested": qty, "available": level(ledger, pid)["available"]}
        for pid, qty in merged
        if qty > level(ledger, pid)["available"]
    ]
    if shortages:
        raise InsufficientStockError(shortages)
    return replace(ledger, reservations={**ledger.reservations, order_id: Reservation(order_id, merged)})


def _with_status(ledger: Ledger, order_id: str, status: str) -> Ledger:
    r = ledger.reservations[order_id]
    return replace(ledger, reservations={**ledger.reservations, order_id: replace(r, status=status)})


def release(ledger: Ledger, order_id: str) -> Ledger:
    r = ledger.reservations.get(order_id)
    if r is None:
        raise ReservationNotFoundError(order_id)
    if r.status == SHIPPED:
        raise ReservationNotReleasableError(order_id)
    return ledger if r.status == RELEASED else _with_status(ledger, order_id, RELEASED)


def ship(ledger: Ledger, order_id: str) -> Ledger:
    r = ledger.reservations.get(order_id)
    if r is None:
        raise ReservationNotFoundError(order_id)
    if r.status != HELD:
        return ledger
    on_hand = dict(ledger.on_hand)
    for pid, qty in r.lines:
        on_hand[pid] -= qty
    return replace(_with_status(ledger, order_id, SHIPPED), on_hand=on_hand)


def ship_if_reserved(ledger: Ledger, order_id: str) -> Ledger:
    return ship(ledger, order_id) if order_id in ledger.reservations else ledger


def release_if_held(ledger: Ledger, order_id: str) -> Ledger:
    r = ledger.reservations.get(order_id)
    return release(ledger, order_id) if r is not None and r.status == HELD else ledger


def set_on_hand(ledger: Ledger, product_id: str, quantity: int) -> Ledger:
    held = reserved(ledger, product_id)
    if quantity < held:
        raise StockBelowReservedError(product_id, held)
    return replace(ledger, on_hand={**ledger.on_hand, product_id: quantity})
