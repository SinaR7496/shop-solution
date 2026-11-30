# Flow: a paid order automatically gets a shipment (Accounting → Logistics)

Pair: Accounting (Mamoun Mourad, Youssef Mohamed, Mohamed Aqel) and Logistics (Mayuri Patil, …).
The shared copy is in the Logistics pull request, `src/features/logistics/docs/session7/flow.md`. This file is Accounting's copy and must say the same.

**Trigger:** Accounting books the full payment of an invoice whose order has a shipping address: `POST /invoices/{invoice_id}/payments` → status `open` → `paid` (shared frontend, MCP tool `record_payment`, or Storefront).

**Steps**

| #   | Who                     | Operation                                                     | Data                                                                                                                                                                                                                                                                                                 |
| --- | ----------------------- | ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Storefront → Accounting | `POST /invoices`                                              | order `ORD-123456` + `storefront_order_id` `O-123456` (same number; derived if missing) + optional `shipping_address` {recipient_name, street, postal_code, city, country} and `shipping_method` (STANDARD\|EXPRESS). Invoice gets `shipment.status = awaiting_payment`                              |
| 2   | Accounting              | `POST /invoices/{id}/payments`                                | payment booked first; it stays booked whatever happens next                                                                                                                                                                                                                                          |
| 3   | Accounting → Logistics  | `POST /shipments`, `Authorization: Bearer <Accounting token>` | `orderId` = **Storefront's order ID unchanged** (O-123456, so the Storefront tracking page finds the shipment), `customerId`, `paymentStatus: "PAID"`, `shippingAddress` {recipientName, street, postalCode, city, country "DE"}, `shippingMethod` (capitals), `paymentReference` = our `payment_id` |
| 4   | Accounting              | stores the answer on the invoice                              | `shipment` {status, shipment_id, last_error, attempts}; shown on the invoice page in the shared frontend                                                                                                                                                                                             |

**Contract changes (additions only, minor version raised)**

- Accounting `openapi.yaml` **0.1.0-draft → 0.2.0**: optional `shipping_address`/`shipping_method` on Order; `customer_id`, `shipping_address`, `shipping_method`, `shipment` on Invoice; `shipment_status`, `shipment_id` on InvoiceSummary; query `shipment_status` on `GET /invoices`; new `POST /invoices/{id}/shipment` (retry). Accounting moves to port **8003** (Logistics keeps 8000).
- Logistics `openapi.yaml`: version **1.3.0**: `POST /shipments` as above, Bearer token that may only create shipments; accepts `O-` and `ORD-` order IDs.

**Errors**

| Logistics answers                                                       | Accounting does                                                                                                 | `shipment.status` |
| ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ----------------- |
| 201                                                                     | keeps `shipmentId`                                                                                              | `created`         |
| 409 `{"error": {"code": "ORDER_ALREADY_HAS_SHIPMENT"}}` (no shipmentId) | treats it as success                                                                                            | `created`         |
| 422 (data wrong)                                                        | no automatic retry; reason shown on the invoice page; fix data, then "Send to Logistics again"                  | `rejected`        |
| 401 / 403 (token)                                                       | same as 422; check `LOGISTICS_API_TOKEN`                                                                        | `rejected`        |
| down, timeout (3 s), 404, 5xx                                           | payment stays booked as "paid, shipment pending"; retried every 15–30 s and with `POST /invoices/{id}/shipment` | `pending`         |

The flow never fails silently: every attempt is logged (`FLOW ORD-… -> Logistics POST /shipments -> 201 => shipment created`) and the state is visible in the API, the UI and via MCP.

**Acceptance criteria**

- AC-1 Given open invoice INV-100001 with a shipping address, when the full payment is booked and Logistics answers 201, then the invoice is `paid` and `shipment.status` is `created` with the `shipment_id` from Logistics.
- AC-2 Given Logistics is down, when the payment is booked, then the answer is 200, the invoice is `paid`, `shipment.status` is `pending`; when Logistics is up again and the retry runs, then it is `created`.
- AC-3 Given Logistics answers 409, then `shipment.status` is `created`.
- AC-4 Given Logistics answers 422, then `shipment.status` is `rejected` with the reason, and the automatic retry does not send it again.
- AC-5 Given an order without shipping address, when it is paid, then Logistics is not called and `shipment.status` is `not_required`.
- AC-6 Given paid invoices with and without shipment, when `GET /invoices?payment_status=paid&shipment_status=pending` is called, then exactly the paid orders without shipment are returned.
- AC-7 Given a paid invoice, when Accounting calls Logistics, then the body has exactly the fields of step 3 with the Bearer token.
- AC-8 Given an incomplete address, a country not like `DE`, or `shipping_method` "express", when the invoice is created, then 422 and no invoice exists.
- AC-9 Given a paid invoice with a shipment, when the invoice page is opened, then it shows the shipment status and ID.
- AC-10 Given Logistics refuses our token (401/403), then `shipment.status` is `rejected`.
- AC-11 Given order ORD-123456 from Storefront order O-123456, when Accounting calls Logistics, then `orderId` is `O-123456` and `paymentReference` is our `PAY-…`; given a `storefront_order_id` with another number, then 422.

Tests: AC-1…AC-8, AC-10, AC-11 in `tests/test_flow.py`, `tests/test_shipments.py`; AC-9 in `frontend/tests/test_j4_shipment.py`; contract and live end-to-end tests in `tests/contract/`.

**Signed off:** Accounting: ____________ (date) · Logistics: ____________ (date)
