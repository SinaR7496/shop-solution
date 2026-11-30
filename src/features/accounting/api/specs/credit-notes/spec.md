# Spec: Credit Notes

## What is a credit note?

When a customer returns items, Logistics sends us a return event. We respond by issuing a **credit note** — a document that says "we owe the customer this much back." It reverses part of the original invoice.

## Trigger

A Logistics return event with:

- `return_id`: starts with `RET-`
- `order_id`: must match the original invoice's `order_id`
- `currency`: must match the invoice currency
- `items[]`: list of `{ product_id, quantity_returned }`

## Rules

1. One credit note per return event. ID format: `CN-<invoice_number>-<sequence>`, e.g. `CN-1042-1`.
2. Only items that appear on the original invoice can be returned. Unknown `product_id` → `ValueError`.
3. `quantity_returned` must be ≥ 1 and ≤ the original quantity on the invoice line.
4. `net_minor` per credit note line = original invoice line `net_minor` × (`quantity_returned` / original `quantity`), rounded half up.
5. VAT per line at the same `vat_rate_percent` as the original invoice line, rounded half up.
6. Totals = sum of lines (never round the total separately).
7. All amounts are `int` cents. Never `float`. Never `round()`.
8. Invalid input → `ValueError`. Never silent defaults.
9. The credit note is immutable (frozen dataclass). It is never edited after creation.
10. `order_id` on the credit note must match the invoice and the return event.
