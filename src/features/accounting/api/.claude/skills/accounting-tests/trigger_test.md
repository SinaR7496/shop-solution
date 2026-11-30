# Skill trigger test record

## Prompt used

"Use the accounting-tests skill. Write tests for invoices.py. Upload: MODULE.md, SKILL.md, test_template.py, expected.py, invoices.py, models.py."

## What Claude did (observed output)

- Read SKILL.md before writing any test code ✅
- Listed MODULE.md rules it would cover before writing (Step 1 of skill) ✅
- Used make_item() / make_order() factory pattern from test_template.py (Step 2) ✅
- Wrote test plan grouped as: normal → rounding → error (Step 3) ✅
- Covered the half-cent check example (150 × 19% = 28.5 → 29, not 28) ✅
- Added parametrized error cases for all invalid inputs ✅
- Flagged that pytest was not available in its sandbox and asked the human to run it ✅
- Self-checked: temporarily mutated the rounding to half-even, confirmed 3 tests caught it ✅

## Result

Skill fired correctly. Output followed all 5 steps and the checklist. 47 tests generated.
Human ran pytest locally: all 47 passed.

## Skill verdict: PASS ✅
