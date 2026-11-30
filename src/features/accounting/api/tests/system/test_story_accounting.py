"""Demo story, Accounting's steps (specs/story-week8/spec.md). Level 2: one test per step, each
from its own reset. Level 3 (Accounting's part): f -> k -> l -> o in order from one reset, checked
after every step. The checks query Accounting's API, never an agent's answer."""
from tests import story_data as story


# ---------------------------------------------------------------- stand-ins for Storefront's checkout
def storefront_buys(accounting, order: dict, gross: int) -> dict:
    """What Storefront does at checkout for Accounting: create the invoice, book the payment."""
    created = accounting.post("/invoices", order)
    assert created.status_code == 201, created.text
    paid = accounting.post(f"/invoices/{created.json()['invoice_id']}/payments", story.payment(order, gross))
    assert paid.status_code == 200, paid.text
    return paid.json()


def storefront_purchase_fails(accounting) -> None:
    """Step l: the stock check fails, so Storefront never sends the order to Accounting."""


# ---------------------------------------------------------------- checks (the expected results of Part 2)
def check_step_f(accounting) -> None:
    invoice = accounting.get("/invoices/INV-200001").json()
    assert invoice["payment_status"] == "paid"
    assert invoice["gross_total_minor"] == story.STEP_F_GROSS
    pack = [line for line in invoice["lines"] if line["product_id"] == "BAT-AA"]
    assert len(pack) == 1, "the pack of 4 is one line"
    assert (pack[0]["packaging_unit"], pack[0]["quantity"], pack[0]["gross_minor"]) == ("pack-4", 1, story.PACK4_GROSS), \
        "cart shows the pack price, not 4 x the single price"


def check_step_k(accounting) -> None:
    invoice = accounting.get("/invoices/INV-200002").json()
    assert invoice["payment_status"] == "paid"
    assert invoice["discount_total_minor"] == story.PROMOTION_DISCOUNT
    assert invoice["lines"][0]["promotion_id"] == story.PROMOTION_ID, "the discount appears on the invoice"
    assert invoice["gross_total_minor"] == story.STEP_K_GROSS


def check_step_l(accounting) -> None:
    assert accounting.get("/invoices", order_id=story.STEP_L_STOREFRONT_ORDER).json()["invoices"] == [], \
        "no invoice for the failed purchase"


def check_step_o(accounting) -> None:
    listed = accounting.get("/invoices", customer_id=story.CUSTOMER_ID).json()["invoices"]
    assert sorted(i["invoice_id"] for i in listed) == ["INV-200001", "INV-200002"], "exactly two invoices"
    assert all(i["payment_status"] == "paid" for i in listed)
    assert sorted(i["discount_total_minor"] for i in listed) == [0, story.PROMOTION_DISCOUNT], "one with the discount"
    assert sum(i["gross_total_minor"] for i in listed) == story.STORY_PAID_TOTAL
    for invoice_id, gross in (("INV-200001", story.STEP_F_GROSS), ("INV-200002", story.STEP_K_GROSS)):
        payments = accounting.get(f"/invoices/{invoice_id}").json()["payments"]
        assert [p["amount_minor"] for p in payments] == [gross], f"{invoice_id} shows its payment"
    check_step_l(accounting)


# ---------------------------------------------------------------- level 2: one test per step
def test_step_f_purchase_creates_invoice_with_pack_price(accounting):
    accounting.reset()
    storefront_buys(accounting, story.step_f_order(), story.STEP_F_GROSS)
    check_step_f(accounting)


def test_step_k_promotion_discount_is_on_the_invoice(accounting):
    accounting.reset()
    storefront_buys(accounting, story.step_k_order(), story.STEP_K_GROSS)
    check_step_k(accounting)


def test_step_l_failed_purchase_has_no_invoice(accounting):
    accounting.reset()
    storefront_purchase_fails(accounting)
    check_step_l(accounting)


def test_step_o_accounting_shows_invoices_and_payments_of_f_and_k(accounting):
    accounting.reset()  # setup: exactly the data step o needs
    storefront_buys(accounting, story.step_f_order(), story.STEP_F_GROSS)
    storefront_buys(accounting, story.step_k_order(), story.STEP_K_GROSS)
    check_step_o(accounting)


# ---------------------------------------------------------------- level 3: Accounting's part of the whole story
def test_story_accounting_part_in_order(accounting):
    accounting.reset()
    assert accounting.get("/invoices").json()["invoices"] == [], "the story starts from an empty Accounting"
    storefront_buys(accounting, story.step_f_order(), story.STEP_F_GROSS)
    check_step_f(accounting)
    storefront_buys(accounting, story.step_k_order(), story.STEP_K_GROSS)
    check_step_k(accounting)
    check_step_f(accounting)  # k left f unchanged
    storefront_purchase_fails(accounting)
    check_step_l(accounting)
    check_step_o(accounting)
