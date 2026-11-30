# MODULE.md clean-up note

Token count (Tokenizer Playground, GPT-5 setting):

- Before: 726 tokens
- After: 621 tokens

## What moved out of MODULE.md and where it went

- Ledger rule: "Posted entries are never edited; corrections are linked reversal entries"  
  Moved to: specs/backlog.md → Ledger section
- Payment rules: refund amounts are positive, same event_id twice → record once, payment_status flow (open→paid→refunded)
  Moved to: specs/backlog.md → Payments and refunds section
- Payout rules: commission per line on net_minor, seller owed = net − commission, payout calculated ≠ transferred
  Moved to: specs/backlog.md → Seller payouts section
- Test conventions detail: test_<what>_<expected>, pytest.raises, parametrize, "normal + half-cent + error" groups
  Moved to: .claude/skills/accounting-tests/SKILL.md → Steps 3–5
- VAT and commission calculation rules (buried inside Interfaces section)
  Moved to: Pulled out into a standalone "Rules for every task" section in the new MODULE.md

## What is new in MODULE.md that was not in the old one

- credit_notes.py added to the Structure
- CN- and RET- added to ID prefixes (credit notes and Logistics returns)
- "Returns and credit notes: see specs/credit-notes/plan.md" added to Interfaces
- specs/<feature>/ and .claude/skills/ added to Structure so the AI knows where to look
- Pitfalls now explicitly says: invoices are never changed — a return creates a credit note

## Why these rules moved

Rules specific to one feature (ledger, payments, payouts) moved to specs/backlog.md so they only appear when that feature is being built. MODULE.md now contains only rules that apply to every task, so the AI never skips the important ones. Test-writing rules moved into the skill so Claude reads them at exactly the right moment — not on every single task.
