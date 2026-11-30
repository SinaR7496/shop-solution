# Implementation Record: Credit Notes

## What was built

`accounting/credit_notes.py` — `issue_credit_note(return_event, invoice, sequence)` function.
`tests/test_credit_notes.py` — 22 pytest tests.

## Key decisions

- Net per returned line: pro-rated from invoice line net_minor (preserves discount).
- VAT: same rate as original line, rounded ROUND_HALF_UP per line.
- Totals: sum of lines (no separate rounding on the total).
- credit_note_id format: `CN-<invoice_number>-<sequence>`.
- Invalid input: raises ValueError for wrong prefix, mismatch, unknown product, bad quantity.

## Modules touched

- `accounting/credit_notes.py` — created (new file)
- `accounting/models.py` — not changed (CreditNote/CreditNoteLine already there)
- `tests/test_credit_notes.py` — created (new file)
- `specs/credit-notes/` — spec.md, plan.md, tasks.md created

## Test results

pytest -v: 43 passed, 0 failed, 0 errors

## What is NOT in scope

- Commission reversal on the credit note
- Idempotency for duplicate return_id
- VAT, bank reconciliation
