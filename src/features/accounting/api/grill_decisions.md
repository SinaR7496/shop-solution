# Grill decisions — Credit Notes

Decisions recorded after grill-me interview with Claude.

1. **Cumulative over-returns (Q1):** Option B. credit_notes.py only checks quantity_returned against the original invoice line quantity. Enforcing cumulative limits (across multiple returns) is the caller's or ledger's responsibility. The sequence number is passed in by the caller.

2. **Rounding drift across partial returns (Q2):** Option A. Each credit note stands alone. Pro-rata rounding per line is acceptable. Drift is acknowledged as a known edge case, not an error.

3. **Duplicate product_id (Q3):** Option A. Duplicate product_id on the invoice or in the return event is invalid and raises ValueError. One product_id → one invoice line; one credit note line per product.

4. **Function signature (Q4):** `issue_credit_note(return_event: dict, invoice: Invoice, sequence: int = 1) -> CreditNote`. The caller loads the invoice; credit_notes.py does not look anything up. invoice_id must start with "INV-" — ValueError if not (mirrors the ORD- check in invoices.py).

5. **Idempotency / duplicate return events (Q5):** Option C. Out of scope for this task. The caller or ledger is responsible for deduplication. credit_notes.py processes whatever it receives.

6. **Zero-amount credit lines (Q6):** Allowed. A fully discounted line has net 0; crediting it yields net 0, VAT 0. This mirrors invoices.py behaviour. No ValueError for zero-value lines.

7. **Return event validation (Q7):** Yes to all three. Empty items[] → ValueError. return_id not starting with RET- → ValueError. quantity_returned must be int ≥ 1; bool, float, string, None all raise ValueError (same strict check as invoices.py _require_int).

8. **Payment status and refunds (Q8):** Out of scope for this task. credit_notes.py only creates the immutable CreditNote dataclass. Payment status transitions (paid → refunded) and ledger entries are separate concerns. A credit note can be issued against an unpaid invoice — the ledger handles whether that is allowed.
