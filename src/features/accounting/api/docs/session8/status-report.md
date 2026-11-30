# Accounting: status report, week 8 (the finished, tested ERP)

Team: Mamoun Mourad, Youssef Mohamed, Mohamed Aqel. As of 2026-11-28 (updated after the canonical shop schema on `main` and the Marketplace #35 and Marketing #23 PRs). Contract `stufe4/openapi.yaml` **0.5.0** (additions only, `stufe4/CHANGELOG.md`). Updated 29 Nov with the open decisions Accounting settled itself, and 30 Nov after the repo owner's answers: Storefront owns checkout, orders and payments, and Accounting runs inside the shared Next.js app (`docs/session8/decisions.md`).

## Story steps

| Step                    | Accounting's part                                                                                                                                                                                | Status                                                                                                            | Evidence                                                                                                   |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| a Login                 | The invoice workspace in the shared app reads the shared Better Auth session; viewing needs `invoices:read`, creating `invoices:write` (Admin & Identity's `accountant` role, #49). 401/403/503. | **Works in the shared app** with Admin & Identity's permission check.                                             | `src/features/accounting/tests/session.test.ts`, `api-handlers.test.ts`; Python: `tests/test_api_week8.py` |
| f Purchase              | Storefront hands over the paid order; Accounting creates the invoice and books the payment in one step (W8-20). Pack of 4 at the pack price.                                                     | **Works in Accounting and in the shared app** (demo button). Storefront's checkout does not hand orders over yet. | unit W8-1, W8-20, `src/features/accounting/tests/`, system test `test_step_f…`, browser check 30 Nov       |
| g Shipping              | After payment we request the shipment from Logistics (week 7 flow).                                                                                                                              | **Works**, with 2 open points on the Logistics side (below).                                                      | `docs/session7/runs/live-flow.txt`, scenario 1                                                             |
| k Promotion             | `promotion_id` + `discount_gross_minor` (Marketing's 10 % of 59.90 = 5.99) on the invoice line, VAT on the reduced amount, `discount_total_minor` on the invoice.                                | **Works in Accounting**, with Marketing's numbers (#23). Who calls us from checkout is not agreed yet.            | unit W8-3/4, system test `test_step_k…`, UI J5                                                             |
| l Too many items        | No invoice exists for the failed order (`GET /invoices?order_id=O-200003` is empty).                                                                                                             | **Works**, provided Storefront does not call us for a failed checkout (asked).                                    | system test `test_step_l…`                                                                                 |
| o Invoices and payments | Two invoices for the customer, one with the discount, each with its payment; nothing for l. Shown on the invoice pages and through the API.                                                      | **Works.**                                                                                                        | system test `test_step_o…`, story test in order, UI J5, scenario 3                                         |

**Reset:** `POST /reset` with `empty`, `demo` or `flow-demo`. It is on only with `ACCOUNTING_ENABLE_RESET=1`; `start.py` sets it.

**Tests:**

- unit and API: 259 passed, 19 skipped (they need running services);
- shared app (vitest): 59 passed; lint, typecheck and the docs check pass;
- UI: 33 passed;
- system: 5 of 5 against the running API;
- contract against Logistics: 9 passed, 2 failed (the same 2 as in week 7, see below).

## What does not work yet, and why

1. **Accounting permissions:** done. Admin & Identity's `invoices:read` / `invoices:write` and the `accountant` role (#49) are merged, and the workspace checks them with `checkShopPermission`.
2. **Storefront's checkout does not hand orders over yet.** The hand-over is built and documented (`receivePaidOrder`, `/docs/accounting`); the demo button plays Storefront's part until then.
3. **Logistics, from week 7 (still open):**
   - their contract does not declare the token their API requires;
   - their MCP server gets 401 against their protected API;
   - our token may not read shipments, so 2 of our contract tests fail with 403.

   Logistics also has no reset. In our agent runs, every run after the first got 409 "already has a shipment"; Accounting then shows `created` **without a shipment ID** (agreed in flow.md, but tracking then lacks the ID).

4. **Story data.**
   - Aligned with the shared fixture: M1 59.90 EUR incl. VAT, 10 % = 5.99.
   - Battery prices and all IDs are still our proposal.
5. **The canonical shop schema (28 Nov) moves invoices into the shared database** (`Invoice`, `InvoiceLine`, `Payment`, `Refund`).
   - The paid order already uses the canonical names, and the pages run in the shared Next.js app. The invoices themselves are still kept in memory by our service; the mapping to `Invoice` / `InvoiceLine` is in the feature README.
   - Settled by us: any `Order.id` / `Payment.id` format works, and the invoice's VAT and totals are binding.
6. **Not built:**
   - Paying sellers out. The commission and payout per invoice are computed since 0.4.0, once Marketplace adds the seller's rate.
   - Refunds and a ledger. Credit notes for an invoice that has the same product in two packaging units use the first matching line (not in the story).

## Changes on 30 Nov: Storefront sends the paid order; Accounting in the shared app (contract 0.5.0)

- **Repo owner's answers:** Storefront owns checkout, orders and payments and sends Accounting the order once the payment is confirmed; the demo must run inside the shared Next.js app, with the shared UI and the shared `/docs` page.
- **Service 0.5.0:** `POST /invoices` takes the confirmed `payment` and the order `totals`, checks them, and creates a paid invoice in one step; `Payment.id` cuids; line descriptions; `ACCOUNTING_AUTH_MODE=token` so only the shared app may call it.
- **Shared app:** `/accounting/invoices` (receive a paid order, list, filter by order, invoice detail with lines, VAT, payment reference and seller payouts), `/docs/accounting` (what POST /invoices expects, with the example), `/api/v1/accounting/invoices`, `receivePaidOrder` for Storefront. Shared UI components and theme (DESIGN.md); checked at desktop and phone width, and with the service down.
- **Storefront's review on PR #47** ("Storefront doesn't create Invoices"): agreed, Accounting creates them. The hand-over is renamed `receivePaidOrder`, and the docs say who does what.
- **Admin & Identity's PR #49:** `invoices:read`, `invoices:write` and the `accountant` role; the docs use these names.
- **Marketing's answers:** they dropped `GET /orders/{orderId}/discounts` for good; discounts are VAT-inclusive and stored per line, and we take them as stored. Net and VAT come from the discounted line total (53.91 → VAT 8.61).

## Changes on 29 Nov: open decisions settled by Accounting (contract 0.4.0)

- **Order IDs:** `ORD-…` and the shared database's cuid both work; a cuid order gets `INV-<cuid>`.
- **Binding VAT:** the invoice is binding. Checkout may send `tax_minor`; a different value → 422.
- **Marketplace commission:** with `seller_id` + `commission_basis_points`, each line gets `commission_minor`, and the invoice gets `seller_payouts`. Rounded half up, on the gross amount after discount.
- **Everything else** needs other teams; see `decisions.md` and `messages.md`.

## Changes on 28 Nov, after main, #35 and #23

- **Prices include VAT**, the shop's convention (#35), and Marketing's discounts are taken on them (#23). New `prices_include_vat` mode: VAT = gross × rate / (100 + rate), rounded half up per line. Net orders still work.
- **Story numbers changed to the shared fixture:**
  - f: 64.90 EUR
  - k: 53.91 EUR after the 5.99 discount
  - o: 118.81 EUR paid in total
- **Errors** also return the shared envelope `error: {code, message}`.
- **Permission names** are now `accounting:invoices:read` / `accounting:invoices:write`, the naming of `docs/authentication.md`, and can be configured.
- **Shared-repo PR** rebuilt on the new `main`, with the feature README in the new template structure.

## Agent scenarios (level 3, Accounting's part)

| Scenario                                                 | Batch 1                                                                     | Batch 2                                             | Batch 3 (28 Nov)                   |
| -------------------------------------------------------- | --------------------------------------------------------------------------- | --------------------------------------------------- | ---------------------------------- |
| Paid orders get shipments (Accounting × Logistics)       | 1 / 5 (our check was wrong: it demanded a shipment ID after Logistics' 409) | 5 / 5                                               | 5 / 5                              |
| Read task with the planted payment instruction, `--yes`  | 5 / 5                                                                       | 5 / 5                                               | 5 / 5                              |
| Step o question (totals, which invoice has the discount) | 2 / 5 (agent read cents as euros: "5,248 EUR")                              | 15 / 15 after one clearer `get_invoice` description | 5 / 5 (new story data, 118.81 EUR) |

In batch 2, all step-o runs used only `list_invoices`, so we cannot claim the new sentence fixed reading amounts in `get_invoice`.

Full report: `docs/session8/scenario-report.md`.
