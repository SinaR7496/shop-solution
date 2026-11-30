# Data ownership: Accounting's proposal for `docs/constitution.md` (shared repo)

To settle in the first meeting of the week. Rows marked **to decide** have no obvious owner. The Accounting rows are what our API 0.5.0 already does.

**Update 28 Nov:** `main` now has the canonical shop schema and its guide (`docs/commerce/README.md`). That guide already names the tables per area; what it leaves open is **who writes** each kind of record. The table below names the writer per table group and marks what is still open.

## Section to add to `docs/constitution.md`

```markdown
## Data ownership (week 8)

Every piece of data has exactly one owner. Every other module reads or changes it only through
the owner's API (its `openapi.yaml`); nobody copies or writes another module's data directly.

| Data                                                                             | Owner                                                                                      | Used by (through the owner's API)                | Note                                                                                                   |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| Users, roles, login session                                                      | Admin & Identity                                                                           | all modules                                      | one session (cookie `erp_access_token`), checked with `GET /auth/check?permission=…`                   |
| Own products: description, images, price, category, dimensions                   | to decide (proposal: Storefront)                                                           | Search, Marketplace, Logistics, Accounting       | one product catalog for the whole ERP                                                                  |
| Packaging units and their prices (single, pack of 4)                             | owner of the product (`ProductVariant` + `OfferItem.priceMinor`, VAT included)             | Storefront, Accounting                           | a pack of 4 is its own variant with its own price; Accounting never multiplies single prices           |
| Relations between products (battery for M1)                                      | owner of the product                                                                       | Search & Recommendations                         | showing them is Search's job                                                                           |
| External products and their sellers                                              | Marketplace                                                                                | Search, Storefront, Accounting                   | commission per sale                                                                                    |
| Stock: available quantity per product                                            | Logistics                                                                                  | Storefront                                       | reserved at checkout, reduced at shipping                                                              |
| Cart and orders (`Cart`, `Order`, `OrderLine`, `OrderAddress`)                   | to decide (proposal: Storefront as checkout owner)                                         | Logistics, Accounting, CRM, Marketplace (sales)  | checkout sends the order to Accounting (`POST /invoices`)                                              |
| Payments (`Payment`)                                                             | to decide: who confirms a payment?                                                         | Accounting, Marketplace (`listSales`), Logistics | `status = CONFIRMED` as the single truth; Accounting books it against the invoice                      |
| Applied discounts (`OrderDiscount`, `OrderDiscountAllocation`)                   | checkout writes once with the order                                                        | Marketing (code limits), Accounting (invoice)    | amounts VAT-inclusive, per line, rounded half up                                                       |
| Shipping orders and tracking                                                     | Logistics                                                                                  | Storefront, CRM, Accounting                      | Accounting creates the shipment request after payment (week 7 flow)                                    |
| Customers, inquiries, tickets, contact history                                   | CRM                                                                                        | Storefront, Marketing                            | every contact ends up in the history                                                                   |
| Promotions and their conditions                                                  | Marketing                                                                                  | Storefront, Accounting                           | Storefront asks Marketing; the order item carries `promotion_id` + `discount_net_minor`                |
| Invoices (`Invoice`, `InvoiceLine`), credit notes, refund bookkeeping (`Refund`) | Accounting                                                                                 | CRM, Storefront, Analytics                       | one invoice per order, never changed afterwards; credit notes need a new table (not in the schema yet) |
| Seller commission                                                                | to decide (proposal: rate on `Seller` by Marketplace, amount per order line by Accounting) | Marketplace dashboard                            | see our comment on PR #35                                                                              |
| Search index and recommendations                                                 | Search & Recommendations                                                                   | Storefront                                       | built from product data, never edited by hand                                                          |

### IDs and prefixes

| Module           | IDs                                                                                                                                                                                                                                    |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Admin & Identity | `usr_<32 hex>`                                                                                                                                                                                                                         |
| Storefront       | `O-<number>` orders                                                                                                                                                                                                                    |
| Accounting       | `ORD-<number>` = Storefront's order with the same number, `INV-<number>` (canonical `Invoice.number`), `PAY-…` (canonical `Payment.operationKey`), `CN-<number>-<n>`. Canonical row IDs are cuids; to decide: the format of `Order.id` |
| Logistics        | `S-<number>` shipments, `RET-…` returns                                                                                                                                                                                                |
| Marketplace      | cuids, no prefixes (contract 3.0.0)                                                                                                                                                                                                    |
| Marketing        | cuids for promotions (contract 0.4.0)                                                                                                                                                                                                  |
| CRM              | to decide                                                                                                                                                                                                                              |

### Rules for every API

- `POST /reset` (or a seed script) brings the module to a known test state. It is on only on test and demo systems.
- Contracts change only by agreement: additions raise the minor version; breaking changes need every consumer's consent.
- One login: every module accepts the same Admin & Identity session; a user never logs in twice.
- Ports (local): Logistics 8000, Storefront 8001, Accounting 8003. Admin & Identity: to decide (its default 8000 clashes with Logistics).
```

## The four questions of the exercise: Accounting's position

1. **Product catalog:** we have no preference; Storefront is fine.
   Accounting needs only what the order item carries: `product_id`, `packaging_unit`, the unit's net price, `vat_category` (`standard` or `reduced`), and `seller_id` for Marketplace products.
   Marketplace should use the same product structure, plus its seller.
2. **Stock (Logistics):**
   - When an order is **placed**, Logistics reserves the stock. If stock is missing, the order fails: no reservation, no invoice (step l).
   - When it is **paid**, Accounting books the payment and requests the shipment (week 7 flow).
   - When it is **shipped**, the reservation becomes a reduction.
   - When it is **cancelled before payment**, the reservation is released, and the invoice stays open or is never created.
   - Cancellation after payment is a refund (backlog, not built).
3. **Login:** we propose a token checked against Admin & Identity (`GET /auth/check`), the way the shared repo's adapter already does. We are against a shared secret: it would have to be copied into every module.
   Accounting accepts the cookie `erp_access_token` (browser) or `Authorization: Bearer <same token>` (services and MCP).
4. **IDs:** see the table. Accounting keeps `ORD-`/`INV-` with Storefront's order number, so `O-200001` ↔ `ORD-200001` ↔ `INV-200001`.

## Who maintains the shared test suite and the resets (proposal)

- **The story's system tests (levels 2 and 3):** a shared folder `tests/system/`, one file per step, maintained by the team that leads the step (table in the exercise). Accounting has written steps f/k/l/o for its part: `tests/system/test_story_accounting.py`.
- **One command:** `ERP_SYSTEM_TESTS=1 python -m pytest tests/system`.
  A shared `conftest.py` calls every module's `POST /reset` before each step test. It is not written yet; its maintainer adds each module's reset URL once that module has one.
- **Agent scenarios:** one `scenarios.yaml` for the whole ERP, each team adding its entries. Accounting's 3 entries are in `scenarios/scenarios.yaml`, the runner in `stufe6/scenario_runner.py`.
