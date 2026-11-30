"""J1: Check invoices (spec §2). Also takes the four state screenshots of the main screen S1."""
from playwright.sync_api import Page, expect

from conftest import API_URL, open_invoice, open_list, shown


def data_rows(page: Page):
    return page.get_by_role("row").filter(has=page.get_by_role("cell"))


def test_invoice_list_shows_demo_invoices(page: Page, screenshot):
    # AC-1
    open_list(page)
    rows = data_rows(page)
    expect(rows).to_have_count(3)
    expect(rows.nth(0).get_by_role("cell")).to_have_text(["INV-1001", "ORD-1001", "60.96 EUR", "Paid"])
    expect(rows.nth(1).get_by_role("cell")).to_have_text(["INV-1002", "ORD-1002", "534.31 EUR", "Open"])
    expect(rows.nth(2).get_by_role("cell")).to_have_text(["INV-1003", "ORD-1003", "40.13 EUR", "Open"])
    screenshot("S1_success")


def test_invoice_list_filter_open_shows_only_open_invoices(page: Page):
    # AC-2
    open_list(page)
    expect(data_rows(page)).to_have_count(3)
    page.get_by_label("Payment status").select_option(label="Open")
    expect(data_rows(page)).to_have_count(2)
    expect(data_rows(page).nth(0).get_by_role("cell").first).to_have_text("INV-1002")
    expect(data_rows(page).nth(1).get_by_role("cell").first).to_have_text("INV-1003")


def test_invoice_list_filter_refunded_shows_empty_message(page: Page, screenshot):
    # AC-3
    open_list(page)
    expect(data_rows(page)).to_have_count(3)
    page.get_by_label("Payment status").select_option(label="Refunded")
    expect(shown(page, "No invoices with status Refunded.")).to_be_visible()
    expect(page.get_by_role("table")).to_have_count(0)
    screenshot("S1_empty")


def test_invoice_detail_shows_lines_totals_and_status(page: Page):
    # AC-4
    open_list(page)
    page.get_by_role("link", name="INV-1002").click()
    expect(page.get_by_role("heading", name="Invoice INV-1002")).to_be_visible()
    expect(shown(page, "Open", exact=True)).to_be_visible()
    expect(page.get_by_role("link", name="ORD-1002")).to_be_visible()
    main = page.get_by_role("main")
    for text in ("Net", "449.00 EUR", "VAT", "85.31 EUR", "Gross", "534.31 EUR"):
        expect(main).to_contain_text(text)
    expect(data_rows(page)).to_have_count(1)
    expect(data_rows(page).first.get_by_role("cell")).to_have_text(
        ["P-300", "1", "449.00 EUR", "19 %", "85.31 EUR", "534.31 EUR"])
    expect(shown(page, "No credit notes for this invoice.")).to_be_visible()


def test_api_down_shows_service_message_and_try_again(page: Page, screenshot):
    # AC-14: requests to the API fail as if it were not running
    page.route(API_URL + "/**", lambda route: route.abort())
    open_list(page)
    expect(shown(page, "The accounting service is not available. Please try again later.")).to_be_visible()
    expect(page.get_by_role("button", name="Try again")).to_be_visible()
    screenshot("S1_error")


def test_slow_api_shows_loading_until_list_appears(page: Page, screenshot):
    # AC-15: the list request is held back until the loading state has been checked
    held = []
    page.route(API_URL + "/invoices", lambda route: held.append(route))
    open_list(page)
    expect(shown(page, "Loading invoices …")).to_be_visible()
    expect(page.get_by_label("Payment status")).to_be_disabled()  # spec §4, S1 loading
    expect(page.get_by_role("table")).to_have_count(0)
    screenshot("S1_loading")
    for route in held:
        route.continue_()
    expect(data_rows(page)).to_have_count(3)


def test_order_id_links_to_storefront_order_page(page: Page):
    # AC-16
    open_invoice(page, "INV-1002")
    expect(page.get_by_role("link", name="ORD-1002")).to_have_attribute("href", "/storefront/orders/ORD-1002")
