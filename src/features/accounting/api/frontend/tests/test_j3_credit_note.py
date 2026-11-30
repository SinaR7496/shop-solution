"""J3: Issue a credit note for a return (spec §2)."""
from playwright.sync_api import Page, expect

from conftest import api, open_invoice, shown

RETURN_P100 = {"return_id": "RET-9001", "order_id": "ORD-1001", "currency": "EUR",
               "items": [{"product_id": "P-100", "quantity_returned": 1}]}


def credit_one_p100(page: Page, return_id: str):
    page.get_by_role("button", name="Credit a return").click()
    page.get_by_label("Return ID").fill(return_id)
    page.get_by_label("Quantity returned for P-100").fill("1")
    page.get_by_role("button", name="Issue credit note").click()


def test_credit_note_is_issued_and_listed(page: Page):
    # AC-11
    open_invoice(page, "INV-1001")
    credit_one_p100(page, "RET-9001")
    expect(shown(page, "Credit note CN-1001-1 issued for return RET-9001: 23.79 EUR.")).to_be_visible()
    listed = page.get_by_role("row").filter(has_text="CN-1001-1")
    expect(listed.get_by_role("cell")).to_have_text(["CN-1001-1", "RET-9001", "23.79 EUR"])


def test_return_credited_twice_shows_conflict_and_keeps_input(page: Page):
    # AC-12: RET-9001 was already credited before the page opened
    api.op_create_credit_note("INV-1001", RETURN_P100)
    open_invoice(page, "INV-1001")
    credit_one_p100(page, "RET-9001")
    expect(shown(page,
        "The credit note was not issued: return RET-9001 was already credited, "
        "or more units would be credited than were invoiced.")).to_be_visible()
    expect(page.get_by_label("Return ID")).to_have_value("RET-9001")


def test_all_quantities_zero_shows_hint_and_sends_no_request(page: Page, api_requests):
    # AC-13
    open_invoice(page, "INV-1001")
    page.get_by_role("button", name="Credit a return").click()
    page.get_by_label("Return ID").fill("RET-9002")
    sent_before = len(api_requests)
    page.get_by_role("button", name="Issue credit note").click()
    expect(shown(page, "Please enter a returned quantity for at least one product.")).to_be_visible()
    page.wait_for_timeout(300)
    assert api_requests[sent_before:] == []
