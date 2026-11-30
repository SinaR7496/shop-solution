# Tasks: Credit Notes

## Task 1 — Implement `issue_credit_note`

File: `accounting/credit_notes.py`
Function signature: `issue_credit_note(return_event: dict, invoice: Invoice, sequence: int = 1) -> CreditNote`

Must:

- Validate `return_id` starts with `RET-`
- Validate `order_id` matches the invoice
- Validate `currency` matches the invoice
- Validate `items` is not empty
- For each returned item: find it on the invoice, check quantity, compute net pro-rata, compute VAT
- Return a frozen `CreditNote` dataclass

## Task 2 — Write tests

File: `tests/test_credit_notes.py`
Use accounting-tests skill. Cover:

- Normal: single item full return
- Normal: partial quantity return
- Normal: multiple items returned
- Rounding: pro-rata that lands on a half-cent
- Error: `return_id` wrong prefix
- Error: `order_id` mismatch
- Error: `product_id` not on invoice
- Error: `quantity_returned` > original quantity
- Error: `quantity_returned` is 0 or negative or float

## Task 3 — Run and verify

`pytest -v tests/test_credit_notes.py` — all green. Then `pytest -v` (all tests) — still green.

## Task 4 — Write implementation record

File: `implementation_record.md` — fill in after tasks 1–3.
