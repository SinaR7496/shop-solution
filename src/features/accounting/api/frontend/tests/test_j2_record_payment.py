"""J2: Record a payment (spec §2)."""
from playwright.sync_api import Page, expect

from conftest import FOCUSED_NAME, api, open_invoice, open_list, tab_until, shown


def fill_payment(page: Page, payment_id: str, amount: str):
    page.get_by_role("button", name="Record payment").click()
    page.get_by_label("Payment ID").fill(payment_id)
    page.get_by_label("Amount received (EUR)").fill(amount)


def test_full_payment_marks_invoice_paid(page: Page):
    # AC-7
    open_invoice(page, "INV-1002")
    fill_payment(page, "PAY-5001", "534.31")
    page.get_by_role("button", name="Book payment").click()
    expect(shown(page, "Payment PAY-5001 booked. Invoice INV-1002 is now paid.")).to_be_visible()
    expect(shown(page, "Paid", exact=True)).to_be_visible()
    expect(page.get_by_role("button", name="Record payment")).to_be_hidden()


def test_wrong_amount_is_rejected_and_inputs_are_kept(page: Page):
    # AC-8
    open_invoice(page, "INV-1002")
    fill_payment(page, "PAY-5001", "500.00")
    page.get_by_role("button", name="Book payment").click()
    expect(shown(page,
        "The payment was not booked. Only the full invoice total of 534.31 EUR can be booked. "
        "Please check the amount.")).to_be_visible()
    expect(shown(page, "Open", exact=True)).to_be_visible()
    expect(page.get_by_label("Payment ID")).to_have_value("PAY-5001")
    expect(page.get_by_label("Amount received (EUR)")).to_have_value("500.00")


def test_empty_payment_id_shows_hint_and_sends_no_request(page: Page, api_requests):
    # AC-9
    open_invoice(page, "INV-1002")
    fill_payment(page, "", "534.31")
    sent_before = len(api_requests)
    page.get_by_role("button", name="Book payment").click()
    expect(shown(page, "Please enter a payment ID like PAY-5001.")).to_be_visible()
    page.wait_for_timeout(300)
    assert api_requests[sent_before:] == []


def test_paid_invoice_has_no_record_payment_button(page: Page):
    # AC-10
    open_invoice(page, "INV-1001")
    expect(shown(page, "Paid", exact=True)).to_be_visible()
    expect(page.get_by_role("button", name="Record payment")).to_be_hidden()


def test_payment_with_keyboard_only(page: Page):
    # AC-17: open INV-1002 by ID and book the payment with Tab, typing and Enter only
    open_list(page)
    expect(page.get_by_role("row")).not_to_have_count(0)
    tab_until(page, "Invoice ID")
    page.keyboard.type("INV-1002")
    page.keyboard.press("Enter")
    expect(page.get_by_role("heading", name="Invoice INV-1002")).to_be_visible()
    tab_until(page, "Record payment")
    page.keyboard.press("Enter")
    assert page.evaluate(FOCUSED_NAME) == "Payment ID"
    page.keyboard.type("PAY-5001")
    page.keyboard.press("Tab")
    assert page.evaluate(FOCUSED_NAME) == "Amount received (EUR)"
    page.keyboard.type("534.31")
    page.keyboard.press("Enter")
    expect(shown(page, "Payment PAY-5001 booked. Invoice INV-1002 is now paid.")).to_be_visible()


def test_invoice_paid_elsewhere_closes_form_with_conflict_message(page: Page):
    # AC-19
    open_invoice(page, "INV-1002")
    fill_payment(page, "PAY-5002", "534.31")
    api.op_record_payment("INV-1002", {"payment_id": "PAY-6001", "amount_minor": 53431, "currency": "EUR"})
    page.get_by_role("button", name="Book payment").click()
    expect(shown(page,
        "The payment was not booked: this payment ID was already used, or the invoice is no longer open. "
        "Please check the payment ID.")).to_be_visible()
    expect(shown(page, "Paid", exact=True)).to_be_visible()
    expect(page.get_by_role("button", name="Record payment")).to_be_hidden()
    expect(page.get_by_label("Payment ID")).to_be_hidden()
