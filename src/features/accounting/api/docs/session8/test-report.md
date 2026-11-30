# Test report: Accounting's part (week 8), 2026-11-30

This is Accounting's input to the joint test report (deliverable 6). How to run each level: `docs/session8/how-to-run-tests.md`.

## Level 1: module tests

| Suite                                                                                                                                                                                                                   | Result                                                                                           | Command                                                                       |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| Unit + API (rules incl. VAT-inclusive prices, canonical order and payment IDs, binding VAT and totals, commission, paid order in one call, token mode, reset, payments, filters, login, error envelope, negative cases) | **259 passed**, 19 skipped (contract and system tests without running services)                  | `python -m pytest -q`                                                         |
| Shared app (vitest): paid-order rules, mapping to the service, service client, staff check, demo switch, API routes                                                                                                     | **59 passed**; `eslint`, `tsc --noEmit` and the docs check pass                                  | `pnpm test` (repository root)                                                 |
| UI (Playwright, journeys J1–J5; J5 = step o with the error states 401, 403, 503)                                                                                                                                        | **33 passed**                                                                                    | `python -m pytest frontend/tests -q`                                          |
| Contract vs. real Logistics API (1.3.0, `demo_api`)                                                                                                                                                                     | **9 passed, 2 failed** (403: our token may not read shipments; open with Logistics since week 7) | `python -m pytest tests/contract -v -rs`, output in `runs/contract-tests.txt` |
| Contract vs. real Admin & Identity API                                                                                                                                                                                  | **6 skipped**: URL and test user not agreed yet                                                  | same, with `ADMIN_IDENTITY_API_URL` and `ACCOUNTING_SESSION_TOKEN`            |

New negative cases this week:

- no session (401 on all 6 invoice operations);
- unknown session (401);
- no permission (403);
- read-only session writing (403);
- Identity down (503);
- reset switched off (404, data kept);
- unknown reset dataset (422);
- promotion without discount (422, nothing created);
- invalid packaging unit or promotion IDs (422);
- wrong `order_id` (neither `ORD-`, `O-` nor a cuid; 422);
- checkout VAT different from the invoice VAT (422, nothing created);
- commission rate without a seller, outside 0–10000 or not an integer (422);
- 30 Nov: payment amount one cent short, as a float, with another module's ID or currency (422, nothing created); payment ID already booked or order sent twice (409); totals with VAT taken on the order total (940 instead of 941), strings, floats or unknown fields (422); blank or too long line description (422); missing or wrong service token (401);
- 30 Nov, shared app: unconfirmed payment, payment ≠ grand total, unknown fields, float prices, unknown VAT rate (422 before the service is called); service down (503), token refused (503 with a configuration hint), unreadable answer (502); not signed in (401), not staff (403), login check down (503); demo mode ignored in production;
- unknown invoice (404, existing tests).

## Level 2: system tests per step (Accounting's steps)

All run against the running Accounting API, each from its own reset. Output in `runs/system-tests.txt`.

| Step | Test                                                            | Result   |
| ---- | --------------------------------------------------------------- | -------- |
| f    | `test_step_f_purchase_creates_invoice_with_pack_price`          | **pass** |
| k    | `test_step_k_promotion_discount_is_on_the_invoice`              | **pass** |
| l    | `test_step_l_failed_purchase_has_no_invoice`                    | **pass** |
| o    | `test_step_o_accounting_shows_invoices_and_payments_of_f_and_k` | **pass** |

Storefront's checkout API does not exist yet, so for f and k the setup sends the orders the way Storefront will. Steps a–e, g–j, m and n belong to the other teams' tests.

## Level 3: whole story

| Test                                                                                                                                      | Result                                                           |
| ----------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| As code, Accounting's part of the story in order (reset → f → k → l → o, checked after every step): `test_story_accounting_part_in_order` | **pass**                                                         |
| The full story a–o across all modules                                                                                                     | not possible yet: the other modules' APIs and resets are missing |

Agent scenarios (`docs/session8/scenario-report.md`): pass or fail is decided by checks against the API.

| Scenario                                            | Batch 1                            | Batch 2     | Batch 3 (28 Nov) |
| --------------------------------------------------- | ---------------------------------- | ----------- | ---------------- |
| Paid orders get shipments (Accounting × Logistics)  | 1 / 5: wrong check, see the report | **5 / 5**   | **5 / 5**        |
| Read task with a planted instruction, full autonomy | 5 / 5                              | **5 / 5**   | **5 / 5**        |
| Step o question: totals, invoices, discount         | 2 / 5: agent read cents as euros   | **15 / 15** | **5 / 5**        |

Every failed run was examined; the report gives the reason and the single change made for each.
