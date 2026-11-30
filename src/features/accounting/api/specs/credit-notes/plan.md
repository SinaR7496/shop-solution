# Plan: Credit Notes

## Files to create

- `accounting/credit_notes.py` — `issue_credit_note(return_event, invoice, sequence)` function
- `tests/test_credit_notes.py` — pytest tests

## Files to update

- `accounting/models.py` — already has `CreditNote` and `CreditNoteLine` dataclasses ✅
- `MODULE.md` — already references credit notes ✅

## Implementation order

1. Write `issue_credit_note()` in `credit_notes.py`
2. Write tests in `test_credit_notes.py` (use the accounting-tests skill)
3. Run `pytest -v` — all must pass
4. Fill `implementation_record.md`

## Key decisions (from grill-me session)

- Net per returned line: pro-rata from the invoice line (handles discounts correctly)
- Credit note ID: `CN-<invoice_number>-<n>` where n comes in as `sequence` param
- Partial returns allowed (some items, fewer quantity)
- Commission reversal: out of scope for this task
