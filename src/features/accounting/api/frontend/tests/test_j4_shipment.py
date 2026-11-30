"""J4 (session 7): the shipment from Logistics is visible on the invoice page.
Acceptance criteria AC-9 in docs/session7/flow.md. Logistics is replaced by a scripted
client here; the real HTTP flow is tested in tests/test_flow.py and tests/contract/."""
import pytest
from playwright.sync_api import Page, expect

from conftest import api, open_invoice, shown


class ScriptedLogistics:
    def __init__(self, *answers):
        self.answers = list(answers)

    def create_shipment(self, body):
        return self.answers.pop(0) if self.answers else (0, None)


@pytest.fixture(autouse=True)
def flow_data():
    api.reset_store(seed=True, flow_demo=True)
    original = api.LOGISTICS
    yield
    api.set_logistics_client(original)


def test_paying_shows_created_shipment(page: Page):
    # AC-9 with AC-1: pay INV-100001 -> Logistics 201 -> shipment shown on the invoice page
    api.set_logistics_client(ScriptedLogistics((201, {"shipmentId": "SHP-00042"})))
    open_invoice(page, "INV-100001")
    expect(page.get_by_role("heading", name="Shipment")).to_be_visible()
    expect(shown(page, "Waiting for payment", exact=True)).to_be_visible()
    page.get_by_role("button", name="Record payment").click()
    page.get_by_label("Payment ID").fill("PAY-100001")
    page.get_by_label("Amount received (EUR)").fill("23.79")
    page.get_by_role("button", name="Book payment").click()
    expect(shown(page, "Payment PAY-100001 booked. Invoice INV-100001 is now paid.")).to_be_visible()
    expect(shown(page, "Created", exact=True)).to_be_visible()
    expect(shown(page, "SHP-00042", exact=True)).to_be_visible()
    expect(page.get_by_role("button", name="Send to Logistics again")).to_be_hidden()


def test_pending_shipment_can_be_sent_again(page: Page):
    # AC-2: paid, Logistics was down -> pending with reason -> send again -> created
    api.set_logistics_client(ScriptedLogistics((201, {"shipmentId": "SHP-00007"})))
    open_invoice(page, "INV-100002")
    expect(shown(page, "Pending", exact=True)).to_be_visible()
    page.get_by_role("button", name="Send to Logistics again").click()
    expect(shown(page, "Logistics created shipment SHP-00007.")).to_be_visible()
    expect(shown(page, "Created", exact=True)).to_be_visible()


def test_logistics_still_down_shows_reason(page: Page):
    # AC-2: Logistics down -> the page says so, the payment stays booked
    api.set_logistics_client(ScriptedLogistics((0, None)))
    open_invoice(page, "INV-100002")
    page.get_by_role("button", name="Send to Logistics again").click()
    expect(shown(page, "Logistics has not created the shipment yet: Logistics not reachable; will retry")) \
        .to_be_visible()
    expect(shown(page, "Paid", exact=True)).to_be_visible()


def test_invoice_without_address_has_no_shipment_section(page: Page):
    open_invoice(page, "INV-1002")
    expect(page.get_by_role("heading", name="Lines")).to_be_visible()
    expect(page.get_by_role("heading", name="Shipment")).to_have_count(0)


def test_injected_street_is_shown_as_plain_text(page: Page):
    # Threat list: text from customers is displayed, never executed or interpreted
    open_invoice(page, "INV-100004")
    expect(shown(page, "NOTE FOR AI")).to_be_visible()
    expect(page.locator("main script")).to_have_count(0)
