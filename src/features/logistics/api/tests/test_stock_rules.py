"""Unit tests of the stock rules (exercise "The Finished, Tested ERP", steps c, f, l).

Stock is counted in single units: a pack of 4 batteries is quantity 4 of product AA.
"""

import pytest

import stock_rules as stock


def ledger(**on_hand: int) -> stock.Ledger:
    return stock.Ledger(on_hand=dict(on_hand), reservations={})


def test_available_is_on_hand_minus_reserved():
    led = stock.reserve(ledger(M1=10), "O-1", [("M1", 3)])
    assert stock.level(led, "M1") == {"productId": "M1", "onHand": 10, "reserved": 3, "available": 7}


def test_pack_of_four_batteries_takes_four_single_units():
    led = stock.reserve(ledger(AA=50, M1=10), "O-1", [("M1", 1), ("AA", 4)])
    assert stock.level(led, "AA")["available"] == 46
    assert stock.level(led, "M1")["available"] == 9


def test_reserving_more_than_available_is_refused_and_names_the_short_product():
    with pytest.raises(stock.InsufficientStockError) as e:
        stock.reserve(ledger(M1=10), "O-1", [("M1", 11)])
    assert e.value.shortages == [{"productId": "M1", "requested": 11, "available": 10}]


def test_a_refused_reservation_changes_nothing_even_for_the_lines_that_would_fit():
    led = ledger(M1=10, AA=2)
    with pytest.raises(stock.InsufficientStockError):
        stock.reserve(led, "O-1", [("M1", 1), ("AA", 4)])
    assert led.reservations == {} and led.on_hand == {"M1": 10, "AA": 2}


def test_duplicate_lines_for_one_product_are_added_up():
    with pytest.raises(stock.InsufficientStockError):
        stock.reserve(ledger(M1=10), "O-1", [("M1", 6), ("M1", 6)])


def test_unknown_product_is_refused():
    with pytest.raises(stock.UnknownProductError):
        stock.reserve(ledger(M1=10), "O-1", [("ZZ", 1)])


def test_second_reservation_for_the_same_order_is_refused():
    led = stock.reserve(ledger(M1=10), "O-1", [("M1", 1)])
    with pytest.raises(stock.ReservationExistsError):
        stock.reserve(led, "O-1", [("M1", 1)])


def test_release_gives_the_units_back_and_is_repeatable():
    led = stock.reserve(ledger(M1=10), "O-1", [("M1", 4)])
    led = stock.release(led, "O-1")
    assert stock.level(led, "M1")["available"] == 10
    assert stock.release(led, "O-1") == led  # releasing twice changes nothing


def test_release_of_an_unknown_order_is_refused():
    with pytest.raises(stock.ReservationNotFoundError):
        stock.release(ledger(M1=10), "O-9")


def test_shipping_reduces_on_hand_and_reserved_together():
    led = stock.reserve(ledger(M1=10), "O-1", [("M1", 2)])
    led = stock.ship(led, "O-1")
    assert stock.level(led, "M1") == {"productId": "M1", "onHand": 8, "reserved": 0, "available": 8}


def test_shipping_twice_reduces_only_once():
    led = stock.ship(stock.reserve(ledger(M1=10), "O-1", [("M1", 2)]), "O-1")
    assert stock.ship(led, "O-1") == led


def test_a_shipped_reservation_cannot_be_released():
    led = stock.ship(stock.reserve(ledger(M1=10), "O-1", [("M1", 2)]), "O-1")
    with pytest.raises(stock.ReservationNotReleasableError):
        stock.release(led, "O-1")


def test_shipping_or_releasing_an_order_without_reservation_is_a_no_op_for_shipments():
    led = ledger(M1=10)
    assert stock.ship_if_reserved(led, "O-9") == led
    assert stock.release_if_held(led, "O-9") == led


def test_set_on_hand_cannot_go_below_what_is_reserved():
    led = stock.reserve(ledger(M1=10), "O-1", [("M1", 4)])
    with pytest.raises(stock.StockBelowReservedError):
        stock.set_on_hand(led, "M1", 3)
    assert stock.level(stock.set_on_hand(led, "M1", 4), "M1")["available"] == 0


def test_set_on_hand_creates_a_new_product():
    assert stock.level(stock.set_on_hand(ledger(), "AA", 50), "AA")["onHand"] == 50


def test_story_dataset_is_the_agreed_example_data():
    led = stock.story_ledger()
    assert led.on_hand == {"M1": 10, "AA": 50}
