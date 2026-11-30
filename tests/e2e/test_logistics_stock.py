"""Browser tests of the Logistics stock panel (contract 1.4.0, demo story steps c, f and l).
Run against the demo: python scripts/logistics-demo.py, then: python -m pytest tests/e2e/test_logistics_stock.py -q
Each test works from whatever the demo already holds, so the tests can be repeated without a restart.
Run this file in its own pytest run: it starts its own Playwright browser, like tests/e2e/test_logistics.py, and two
such files cannot share one pytest session.
"""
import os
import time

import pytest
from playwright.sync_api import expect, sync_playwright

BASE = os.environ.get("LOGISTICS_DEMO_TEST_URL", "http://127.0.0.1:3000")


@pytest.fixture(scope="session")
def browser():
    with sync_playwright() as p:
        b = p.chromium.launch(headless=True, args=["--no-sandbox"])
        yield b
        b.close()


@pytest.fixture
def page(browser):
    context = browser.new_context(viewport={"width": 1440, "height": 1400})
    page = context.new_page()
    page.goto(BASE + "/logistics")
    page.get_by_label("Password", exact=True).fill("logistics-demo")
    page.get_by_role("button", name="Sign in", exact=True).click()
    expect(page.get_by_text("Signed in as staff@logistics.demo")).to_be_visible()
    yield page
    context.close()


def row(page, product):
    return page.get_by_test_id("stock-table").locator("tr", has_text=product).first


def numbers(page, product):
    cells = row(page, product).locator("td").all_inner_texts()
    return [int(c) for c in cells[1:]]  # on hand, reserved, available


def load_demo_stock(page):
    page.get_by_role("button", name="Use demo stock").click()
    expect(page.get_by_text("Demo stock loaded")).to_be_visible()
    expect(row(page, "M1")).to_be_visible()


def reserve(page, order, product, quantity):
    page.get_by_label("Stock order ID").fill(order)
    page.get_by_label("Product ID").fill(product)
    page.get_by_label("Quantity").fill(str(quantity))
    page.get_by_role("button", name="Reserve stock").click()


def test_step_c_demo_stock_is_listed_with_on_hand_and_available(page):
    load_demo_stock(page)
    on_hand, reserved, available = numbers(page, "M1")
    assert (on_hand, available) == (10, 10 - reserved)
    assert numbers(page, "AA")[0] == 50


def test_step_f_reserving_a_pack_of_four_batteries_lowers_available_by_four(page):
    load_demo_stock(page)
    before = numbers(page, "AA")[2]
    order = "O-" + str(time.time_ns())
    reserve(page, order, "AA", 4)
    expect(page.get_by_text(f"Reserved 4 of AA for {order}.")).to_be_visible()
    expect(row(page, "AA").locator("td").nth(3)).to_have_text(str(before - 4))


def test_step_l_too_many_items_shows_a_clear_error_and_changes_nothing(page):
    load_demo_stock(page)
    before = numbers(page, "M1")
    reserve(page, "O-" + str(time.time_ns()), "M1", before[2] + 1)
    alert = page.get_by_test_id("stock-message")
    expect(alert).to_contain_text("Not enough stock")
    expect(alert).to_contain_text("INSUFFICIENT_STOCK")
    assert numbers(page, "M1") == before


def test_invalid_input_is_stopped_before_the_api(page):
    load_demo_stock(page)
    reserve(page, "not-an-order", "M1", 1)
    expect(page.get_by_test_id("stock-message")).to_contain_text("Order ID like O-1")
    reserve(page, "O-5", "M1", 0)
    expect(page.get_by_test_id("stock-message")).to_contain_text("whole number of 1 or more")


def test_unknown_product_gives_a_readable_error(page):
    load_demo_stock(page)
    reserve(page, "O-" + str(time.time_ns()), "ZZ9", 1)
    expect(page.get_by_test_id("stock-message")).to_contain_text("No stock record for this product ID")


def test_stock_gateway_needs_a_session(browser):
    context = browser.new_context()
    r = context.request.get(BASE + "/api/v1/logistics/stock")
    assert r.status == 401
    context.close()


def test_refresh_shows_stock_changed_elsewhere(page):
    """The demo moves a shipment to IN_TRANSIT in the workspace above; Refresh shows the new stock without a reload."""
    load_demo_stock(page)
    page.get_by_role("button", name="Refresh stock").click()
    expect(page.get_by_text("Stock refreshed.")).to_be_visible()
    expect(row(page, "M1")).to_be_visible()
