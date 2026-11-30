# openapi.yaml – note on the neighbour review

Contract: `openapi.yaml` (OpenAPI 3.1, Accounting module). Version: `0.1.0-draft`.
It has 5 operations: listInvoices, getInvoice, createInvoice, recordPayment and createCreditNote.

## Status of the review

The review with our neighbouring team (Team B: Logistics / Marketing) has **not happened yet**.
So the version stays `0.1.0-draft`. After the review it becomes `1.0.0`.

**Changes after the review: none yet.**

## Points we will bring to the review

1. Order ID prefix: we use `ORD-`, but the Logistics example uses `O-`.
2. Product and seller ID formats (`P-...`, `SEL-...` are placeholders).
3. Payment body: `payment_id, amount_minor, currency`. Do we accept the Storefront payment event as it is?
4. The fields of the Logistics return event: `return_id, order_id, currency, items[product_id, quantity_returned]`.
5. Does Marketplace need commission and payout operations in this version?
6. Partial payments, and who sets the status `refunded`.
7. Port clash: Logistics and Accounting both default to port 8000.
8. Found in the agent run: `createCreditNote` takes both `invoice_id` and `order_id`, which is redundant. Should it take only the return event?
