"""J1b: Find an invoice by ID and correct a typo (spec §2)."""
from playwright.sync_api import Page, expect

from conftest import open_list, tab_until, shown


def find(page: Page, invoice_id: str):
    page.get_by_label("Invoice ID").fill(invoice_id)
    page.get_by_role("button", name="Open", exact=True).click()


def test_unknown_invoice_shows_not_found_and_keeps_input(page: Page):
    # AC-5
    open_list(page)
    find(page, "INV-2000")
    expect(shown(page, "Invoice INV-2000 not found. Please check the ID.")).to_be_visible()
    expect(page.get_by_label("Invoice ID")).to_have_value("INV-2000")


def test_corrected_invoice_id_opens_the_invoice(page: Page):
    # J1b step 2: unknown ID -> error -> fix the ID -> "Open" again -> invoice
    open_list(page)
    find(page, "INV-2000")
    expect(shown(page, "Invoice INV-2000 not found. Please check the ID.")).to_be_visible()
    find(page, "INV-1002")
    expect(page.get_by_role("heading", name="Invoice INV-1002")).to_be_visible()


def test_order_id_as_invoice_id_shows_hint_and_sends_no_request(page: Page, api_requests):
    # AC-6
    open_list(page)
    expect(page.get_by_role("row")).not_to_have_count(0)
    sent_before = len(api_requests)
    find(page, "ORD-1002")
    expect(shown(page, "Please enter an invoice ID like INV-1042.")).to_be_visible()
    page.wait_for_timeout(300)
    assert api_requests[sent_before:] == []


def test_invoice_id_field_comes_before_the_list_in_tab_order(page: Page):
    # AC-18
    open_list(page)
    expect(page.get_by_role("row")).not_to_have_count(0)
    passed = tab_until(page, "Payment status")
    assert "Invoice ID" in passed, f"Tab order was {passed}"
