"""Journey 5 (week 8, step o of the demo story): Accounting shows the invoices and payments of
steps f and k; nothing exists for the failed purchase of step l. Criteria: specs/story-week8/spec.md
W8-11 and W8-12 (and ui-spec.md §3 S2, §4 states)."""
import json

from playwright.sync_api import Page, expect

from conftest import API_URL, PAGE_URL, api, open_list, shown
from tests import story_data as story


def story_after_f_and_k():
    api.reset_store(seed=False)
    for order, gross in ((story.step_f_order(), story.STEP_F_GROSS), (story.step_k_order(), story.STEP_K_GROSS)):
        invoice = api.op_create_invoice(order)
        api.op_record_payment(invoice.invoice_id, story.payment(order, gross))


def data_rows(page: Page):
    return page.get_by_role("row").filter(has=page.get_by_role("cell"))


def test_step_o_list_shows_exactly_the_two_story_invoices(page: Page):
    # W8-11: two invoices, both paid; none for the failed purchase O-200003
    story_after_f_and_k()
    open_list(page)
    expect(data_rows(page)).to_have_count(2)
    expect(data_rows(page).nth(0).get_by_role("cell")).to_have_text(["INV-200001", "ORD-200001", "64.90 EUR", "Paid"])
    expect(data_rows(page).nth(1).get_by_role("cell")).to_have_text(["INV-200002", "ORD-200002", "53.91 EUR", "Paid"])


def test_step_o_invoice_with_promotion_shows_discount_and_payment(page: Page):
    # W8-12: discount with its promotion, and the payment
    story_after_f_and_k()
    page.goto(PAGE_URL + "#/accounting/invoices/INV-200002")
    expect(page.get_by_role("heading", name="Invoice INV-200002")).to_be_visible()
    main = page.get_by_role("main")
    expect(main).to_contain_text("Discount (already deducted)")
    expect(shown(page, "M1: discount 5.99 EUR incl. VAT (promotion PROMO-M1-10)")).to_be_visible()
    expect(shown(page, "PAY-200002: 53.91 EUR")).to_be_visible()
    expect(data_rows(page).first.get_by_role("cell")).to_have_text(
        ["M1", "1", "45.30 EUR", "19 %", "8.61 EUR", "53.91 EUR"])


def test_step_o_invoice_with_pack_shows_pack_price(page: Page):
    # W8-12: the pack of 4 is one line at the pack price
    story_after_f_and_k()
    page.goto(PAGE_URL + "#/accounting/invoices/INV-200001")
    expect(shown(page, "BAT-AA: packaging unit pack-4, 5.00 EUR incl. VAT per unit")).to_be_visible()
    expect(page.get_by_role("main")).not_to_contain_text("Discount (already deducted)")
    expect(data_rows(page)).to_have_count(2)


def test_unpaid_invoice_says_no_payment_yet(page: Page):
    # W8-12
    page.goto(PAGE_URL + "#/accounting/invoices/INV-1002")
    expect(page.get_by_role("heading", name="Payments")).to_be_visible()
    expect(shown(page, "No payment booked yet.")).to_be_visible()


def _answer(status: int):
    def handle(route):
        route.fulfill(status=status, content_type="application/json",
                      headers={"Access-Control-Allow-Origin": "*"}, body=json.dumps({"detail": "x"}))
    return handle


def test_not_signed_in_shows_sign_in_text_instead_of_data(page: Page):
    # W8-12 error state: the API answers 401 (no shared login session)
    page.route(API_URL + "/**", _answer(401))
    open_list(page)
    expect(shown(page, "Please sign in to the ERP first.")).to_be_visible()
    expect(page.get_by_role("table")).to_have_count(0)
    expect(page.get_by_role("button", name="Try again")).to_have_count(0)


def test_not_signed_in_on_invoice_page(page: Page):
    # W8-12 error state on S2
    page.route(API_URL + "/**", _answer(401))
    page.goto(PAGE_URL + "#/accounting/invoices/INV-200001")
    expect(shown(page, "Please sign in to the ERP first.")).to_be_visible()


def test_no_permission_shows_no_access_text(page: Page):
    # W8-12 error state: signed in, but without invoices:read
    page.route(API_URL + "/**", _answer(403))
    open_list(page)
    expect(shown(page, "You do not have access to Accounting.")).to_be_visible()
    expect(page.get_by_role("table")).to_have_count(0)


def test_login_check_down_shows_its_own_text(page: Page):
    # W8-12 error state: Admin & Identity unreachable (503 from our API)
    page.route(API_URL + "/**", _answer(503))
    open_list(page)
    expect(shown(page, "Your login cannot be checked right now.")).to_be_visible()
