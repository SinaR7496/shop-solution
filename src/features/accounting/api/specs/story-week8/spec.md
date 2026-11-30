# Spec: Accounting in the demo story (week 8, the finished, tested ERP)

The ERP runs one story through all modules (steps a to o, exercise "The Finished, Tested ERP").
Accounting **leads step o** and **takes part in steps f and k**. It also needs a reset, and it accepts the shared login.
Contract: `stufe4/openapi.yaml` **0.5.0** (additions only; 0.4.0 adds W8-16 to W8-18, 0.5.0 adds W8-19 to W8-21; the decisions are in `docs/session8/decisions.md`). W8-22 is the shared Next.js app (`src/features/accounting/contract/openapi.yaml` 1.0.0).

## Story data (the same in every module)

Prices **include VAT**, the shared shop's convention: Marketplace 3.0.0 says "1999 = EUR 19.99, VAT included". So the story's orders send `prices_include_vat: true`.

M1 = 59.90 EUR and 10 % = 5.99 EUR are the shared fixture (shared-shop integration plan, and the story test in Marketing #23). The battery prices and all IDs are Accounting's proposal until the catalog owner confirms them.

| What                       | ID                                                               | Price incl. VAT                     | VAT (19 %) | Net   |
| -------------------------- | ---------------------------------------------------------------- | ----------------------------------- | ---------- | ----- |
| Wireless mouse M1          | `M1`                                                             | 59.90 EUR (`5990`)                  | 9.56       | 50.34 |
| AA battery, single         | `BAT-AA`, packaging unit `single`                                | 1.50 EUR (`150`)                    | 0.24       | 1.26  |
| AA battery, pack of 4      | `BAT-AA`, packaging unit `pack-4` (= the product variant's code) | 5.00 EUR (`500`), not 4 × 1.50      | 0.80       | 4.20  |
| Promotion: 10 % off the M1 | `PROMO-M1-10` (stand-in; Marketing's IDs are cuids)              | discount 5.99 EUR (`599`) on one M1 |            |       |
| Test customer              | `CUS-STORY-1`                                                    |                                     |            |       |

Step f: order `ORD-200001` (Storefront `O-200001`) contains M1 × 1 and BAT-AA pack-4 × 1.
Totals: gross 6490 (64.90 EUR), VAT 956 + 80 = 1036, net 5454. Paid with `PAY-200001`.

Step k: order `ORD-200002` contains M1 × 1 with `discount_gross_minor` 599 and `promotion_id` `PROMO-M1-10`.
Totals: gross 5391 (53.91 EUR), VAT 861, net 4530. Paid with `PAY-200002`.

Step o: the customer paid 6490 + 5391 = 11881 in total (118.81 EUR).

Step l: the purchase fails in Storefront/Logistics, so order `O-200003` reaches Accounting never and has no invoice.

## Who computes what

- **The product owner sets the price of a packaging unit.** Storefront sends `unit_price_net_minor` = the pack price, with `packaging_unit`. Accounting copies it and never multiplies single prices.
- **Marketing decides whether a promotion applies.** Its `POST /discounts/validate` returns the discount per item, rounded half up per line, on the VAT-inclusive price Storefront sent. Checkout stores it in `OrderDiscountAllocation`. Storefront sends it to us as `discount_gross_minor` with `promotion_id`. Accounting copies both.
- **Accounting computes** VAT, net and gross per line, the totals and `discount_total_minor`, and books the payment.
  - In VAT-inclusive orders, VAT = gross × rate / (100 + rate), rounded half up per line, and net = gross − VAT.
  - In net orders, VAT = net × rate / 100, as before.

## Acceptance criteria

- **W8-1** Given an item with `packaging_unit` `pack-4` at the pack price (net order: `unit_price_net_minor` 420; VAT-inclusive order: `unit_price_gross_minor` 500) and quantity 1, when the invoice is created, then the line has net 420, VAT 80 and gross 500, and carries `packaging_unit` and the unit price.
- **W8-2** A `packaging_unit` or `promotion_id` that is not a string of letters, digits, `-` or `_` (at most 32 or 64 characters) raises ValueError → 422.
- **W8-3** Given M1 with a promotion discount, the line carries the discount and the `promotion_id`, and the invoice has it in `discount_total_minor`, with VAT on the reduced amount.
  - Net order: M1 net 2100 minus 210 gives net 1890, VAT 359, gross 2249.
  - VAT-inclusive story order: 5990 minus 599 gives gross 5391, VAT 861, net 4530.
- **W8-4** A `promotion_id` with `discount_net_minor` 0 raises ValueError → 422: a promotion that does not show on the invoice is an error.
- **W8-5** `discount_total_minor` is the sum of the line discounts; 0 without discounts.
- **W8-6** After a payment is booked, the invoice lists it in `payments` (`payment_id`, `amount_minor`, `currency`). Before that, `payments` is empty.
- **W8-7** `GET /invoices?customer_id=…` returns only that customer's invoices. `?order_id=` accepts `ORD-123`, `O-123` (same number) or, since 0.4.0, a canonical order ID (cuid), and returns that order's invoice, or an empty list when the order has no invoice (step l). Anything else → 422.
- **W8-8** `POST /reset` with `dataset` `empty` (the default) leaves 0 invoices; `demo` 3; `flow-demo` 8. An unknown dataset → 422. Without `ACCOUNTING_ENABLE_RESET=1` → 404, and nothing is deleted.
- **W8-9** With `ACCOUNTING_AUTH_MODE=identity`:
  - no session → 401;
  - a session Admin & Identity refuses (401) → 401;
  - a session without the permission → 403;
  - Admin & Identity not reachable → 503;
  - an allowed session → the normal answer.
    GET asks for `accounting:invoices:read`, POST for `accounting:invoices:write` (changeable with `ACCOUNTING_READ_PERMISSION` / `ACCOUNTING_WRITE_PERMISSION`). The session is accepted as the cookie `erp_access_token` or as `Authorization: Bearer`. `/health` and `/reset` need no session.
- **W8-10** With `ACCOUNTING_AUTH_MODE` unset or `off`, no session is needed (local development, all older tests).
- **W8-11 (step o)** After reset, steps f and k, and the failed step l:
  - `GET /invoices?customer_id=CUS-STORY-1` returns exactly two invoices, both `paid`;
  - INV-200002 has `discount_total_minor` 599 and its line has `promotion_id` `PROMO-M1-10`;
  - INV-200001 has `discount_total_minor` 0 and the pack line at 500 gross;
  - together they total 11881 (118.81 EUR);
  - each invoice lists its one payment;
  - `GET /invoices?order_id=O-200003` is empty.
- **W8-13 (VAT-inclusive prices)** With `prices_include_vat: true`, the line's VAT is gross × rate / (100 + rate), rounded half up (5990 → 956, rounds down; 1000 → 160, rounds up; 535 at 7 % → 35), and net = gross − VAT. The line carries `unit_price_gross_minor` / `discount_gross_minor`, and its net pair is `null`. An exact half cent cannot occur for 19 % or 7 % on whole cents.
- **W8-14** A net field in a VAT-inclusive order, a gross field in a net order, a missing price of the order's kind, or a `prices_include_vat` that is not a boolean → 422.
- **W8-15** Every error keeps `detail` and carries `error: {code, message}`:
  - `VALIDATION_ERROR` 422, `NOT_FOUND` 404, `CONFLICT` 409;
  - `UNAUTHENTICATED` 401, `FORBIDDEN` 403, `IDENTITY_UNAVAILABLE` 503.
- **W8-16 (0.4.0, order IDs)** An order may carry the shared database's order ID (a cuid: a lowercase letter, then 23 to 31 lowercase letters or digits). It gets the invoice `INV-<that ID>`, the same ID is its `storefront_order_id` (sent to Logistics), and the `order_id` filter finds it. `ORD-…` keeps working. Any other ID (another module's prefix, uppercase, too short, other characters, not a string) → 422.
- **W8-17 (0.4.0, binding VAT)** The invoice is the binding tax document. An item may carry `tax_minor`, the VAT checkout showed for the line. If it equals Accounting's VAT for the line (after the discount, rounded half up per line), the invoice is created; otherwise → 422 and nothing is created. Story step k: 5391 gross → VAT 861 accepted; 956 (VAT before the discount) rejected. Half cent: net 50 at 19 % → 10 accepted, 9 rejected. A `tax_minor` that is not a non-negative integer → 422.
- **W8-18 (0.4.0, Marketplace commission)** An item with `seller_id` may carry `commission_basis_points` (0 to 10000, the seller's rate at purchase). Then `commission_minor` = line gross after discount × rate / 10000, rounded half up (10000 at 1500 → 1500; 1004 at 1250 → 126; 5391 at 1200 → 647; a net line of 2100 → gross 2499 at 1000 → 250). The invoice's `seller_payouts` lists per seller `gross_minor`, `commission_minor` and `payout_minor` = gross − commission, sorted by `seller_id`; shop lines and seller lines without a rate are not in it. A rate without `seller_id`, outside 0 to 10000 or not an integer → 422.
- **W8-12 (UI, step o)** The invoice page shows the discount with its promotion, the packaging unit with its unit price, and the payments ("No payment booked yet." before one exists). When the API answers 401, every screen shows "Please sign in to the ERP first. …" instead of data; 403 shows the no-access text.

- **W8-19 (0.5.0, IDs and descriptions)** A payment ID is our `PAY-…` or the shared `Payment.id` (a cuid), on `POST /invoices` and on `POST /invoices/{id}/payments`. An item may carry `description` (1 to 200 characters after trimming), copied to the invoice line; blank, not a string or longer → 422. Without it the line's `description` is null, as before.
- **W8-20 (0.5.0, paid order in one call)** Storefront sends the order once the payment is confirmed. `POST /invoices` with `payment` (`payment_id`, `amount_minor`, optional `currency`, `provider`, `provider_reference`, `confirmed_at`) creates the invoice with status `paid` and lists the payment with its reference. Story step k with shipping: line 5391 after the 599 discount (VAT 861) + shipping line 499 (VAT 80) = 5890, VAT 941; a payment of 5889 or 5890.0 → 422, a payment ID already booked → 409, the same order again → 409. Nothing is created in any error case. With a shipping address the shipment request to Logistics starts at once.
- **W8-21 (0.5.0, totals)** `totals` (`tax_minor`, `gross_minor`) must equal the invoice's totals: 941 / 5890 accepted; 940 (VAT taken once on the 5890 total) → 422; strings, floats, unknown fields or a non-object → 422; nothing is created.
- **W8-22 (shared Next.js app)** Storefront creates no invoice: it hands the paid order to Accounting with `receivePaidOrder(paidOrder)` from `@/features/accounting/server`, which takes the paid order with the shared schema's names (`Order`, `OrderLine`, `OrderDiscountAllocation`, `Payment`), checks it (payment `CONFIRMED`, amount = grand total, discount at most the line, promotion only with a discount, rate only with a seller, unknown fields rejected) and sends it to the service (shipping as its own 19 % line). Results: ok with the paid invoice; 422 with field errors (the service is not called); 409, 404 passed on; 503 when the service is down or refuses the token; 502 for an unreadable answer. `/accounting/invoices` shows the invoices to accounts with `invoices:read`, and only accounts with `invoices:write` create (Admin & Identity's `accountant` role; 401/403/503 otherwise), or to anyone in local demo mode, which is ignored in production. `/docs/accounting` documents the hand-over with the same example the tests use.

## Not in scope this week

- Paying sellers out (moving money), commission on refunds and credit notes, VAT on the commission itself, refunds, and a ledger: see `specs/backlog.md`. Since 0.4.0 Accounting computes the commission and payout per invoice (W8-18), but does not pay anything.
- Credit notes for invoices that hold the same product twice (for example single and pack-4 of BAT-AA). Credit notes match lines by `product_id` and use the **first** matching line, which can be the wrong packaging unit. Returns are not part of the story. Fixing it needs `packaging_unit` in the Logistics return event (backlog).
