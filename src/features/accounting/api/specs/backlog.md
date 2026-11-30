# Backlog: rules moved out of MODULE.md

These rules belong to single features. Each becomes the start of that feature's `spec.md` when the feature is built.

## Ledger (`specs/ledger/`)

- Posted ledger entries are never edited or deleted; corrections are linked reversal entries.

## Payments and refunds (`specs/payments/`)

- Planned interface, from Storefront, payment/refund event: `event_id`, `order_id`, `payment_id` or `refund_id`, `amount_minor`, `currency`. IDs: `EVT-`, `PAY-`, `REF-`. (Today the API only books a full payment: `recordPayment` in `stufe4/openapi.yaml`.)
- Refund amounts are positive numbers.
- The same `event_id` twice → record once.
- `payment_status` changes: `open` → `paid` → `refunded`.

## Seller payouts (`specs/payouts/`)

- Planned interface: from Marketplace `seller_id`, `commission_rate_percent`; to Marketplace `seller_id`, `amount_owed_minor`, `currency`.
- Commission per line on `net_minor`, rounded half up to cents.
- Seller owed = `net_minor` − commission, summed per seller.
- Payout calculated ≠ payout transferred: Accounting only calculates.
