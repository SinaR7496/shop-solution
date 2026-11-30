---
name: accounting-tests
description: How the Accounting team writes pytest tests for money calculations in the ERP accounting module (invoices, VAT, credit notes, refunds, commissions, payouts, any *_minor cent amounts). Use when asked to write, add, extend, fix or review tests or test cases in the accounting module, including rounding and half-cent tests. Do not use for explaining concepts, writing documentation, or code changes that involve no tests.
---

# Accounting tests

Follow these steps every time you write or change a test in the accounting module.

## Steps

1. **Find the rule.** Each test checks exactly one acceptance criterion from `specs/<feature>/spec.md` or one rule from `MODULE.md`. Put its ID in a comment, e.g. `# AC-4`.
2. **Name it.** File: `tests/test_<module>.py`. Test: `test_<what>_<expected>`, e.g. `test_credit_line_partial_return_rounds_half_up`.
3. **Cover three cases for every calculation:**
   - normal case (whole numbers),
   - half-cent case (an exact .5 cent that must round **up**),
   - error case (`pytest.raises(ValueError)`).
4. **Get expected numbers from the script**, never from a float calculator and never from `round()`:
   `python .claude/skills/accounting-tests/scripts/expected.py percent 50 19` → `10`
   `python .claude/skills/accounting-tests/scripts/expected.py share 1001 1 2` → `501`
5. **Write amounts as int cents** with underscores: `10_000`, never `100.0`.
6. **Group invalid inputs** with `@pytest.mark.parametrize` in one error test.
7. **Use builder helpers** (`make_item`, `make_order`, `make_line`) with defaults and keyword overrides. Copy them from `reference/test_template.py`.
8. **Never change an existing test to make code pass.** If a test looks wrong, stop and report it.
9. **Run** `pytest -q`. Every test must pass before you finish.

## Check example (must always stay true)

1 item, `unit_price_net_minor` 10_000, `discount_net_minor` 1_000, `standard` → net 9_000, VAT 1_710, gross 10_710.
