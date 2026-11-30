# Accounting

## Scope and status

Owned by the Accounting team (Mamoun Mourad, Youssef Mohamed, Mohamed Aqel): invoices with German VAT, payments booked against invoices, Marketplace commission, credit notes for returns, and the shipment request to Logistics after payment. Accounting never moves real money. See the [team directory](../../../docs/team-ownership.md).

Storefront owns checkout, orders and payments; Accounting owns invoices. Storefront creates no invoice: once a payment is `CONFIRMED`, it hands the paid order to Accounting, and Accounting creates the invoice and books the payment in one step (story steps f and k).

| Part                        | Where                                                                                                                                                                                                                                                                   |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| In the shared Next.js app   | Invoice workspace [`/accounting/invoices`](../../app/accounting/invoices/page.tsx), developer docs [`/docs/accounting`](../../app/docs/accounting/page.tsx), routes `/api/v1/accounting/invoices`. Code in this folder: `components/`, `schemas/`, `server/`, `tests/`. |
| Shared-app contract         | [contract/openapi.yaml](contract/openapi.yaml) **1.0.0**, also served at `/docs/accounting/openapi.yaml`.                                                                                                                                                               |
| Accounting service          | Python/FastAPI in [api/](api/README.md), in memory, port 8003, set up like the Logistics API. It computes and stores the invoices; the app calls it with a service token.                                                                                               |
| Service contract            | [api/stufe4/openapi.yaml](api/stufe4/openapi.yaml) **0.5.0** ([changelog](api/stufe4/CHANGELOG.md)).                                                                                                                                                                    |
| MCP server, agents, records | `api/stufe4/`, `api/stufe6/`, and the course records of weeks 4 to 8 in `api/docs/` and `api/specs/`.                                                                                                                                                                   |

Decided by Accounting:

- any order ID works: `ORD-…` or the shared database's cuid; payments likewise (`PAY-…` or `Payment.id`);
- the invoice's VAT is binding: checkout's per-line VAT and order totals are checked against it;
- Marketplace commission and payout are computed per invoice from the seller's rate at purchase;
- the paid order arrives with its confirmed payment, and both are booked in one step.

Still open, outside Accounting:

- the seller's commission rate as a `Seller` field (Marketplace).

## Run locally

1. **Accounting service.** From `src/features/accounting/api/`, once: `python -m venv .venv`, activate it, `pip install -r requirements.txt` and `playwright install chromium`. Copy `.env.example` to `.env` (never commit it). Then `python start.py` starts it on `http://localhost:8003` (docs at `/docs`).
2. **Shared app.** In the root `.env`, set `ACCOUNTING_DEMO_MODE="true"` for the local demo, then `pnpm dev` and open `/accounting/invoices`. **Receive a paid order** plays Storefront's part: a paid order arrives the way checkout sends it and becomes a paid invoice.

| Variable (root `.env`, shared app) | Purpose                                                                                                        |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `ACCOUNTING_API_URL`               | The Accounting service; default `http://127.0.0.1:8003`.                                                       |
| `ACCOUNTING_API_TOKEN`             | Service token, the same random value as in the service's `.env`. Never commit it.                              |
| `ACCOUNTING_DEMO_MODE`             | `true` opens the workspace without a login and shows the demo button. Ignored when `NODE_ENV` is `production`. |

| Variable (`api/.env`, service)                              | Purpose                                                                                                                                   |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `ACCOUNTING_AUTH_MODE`                                      | `token`: only the shared app may call, with `ACCOUNTING_API_TOKEN`. `identity`: the external Admin & Identity session. `off`: local work. |
| `ACCOUNTING_API_TOKEN`                                      | The service token for `token` mode.                                                                                                       |
| `ACCOUNTING_ENABLE_RESET`                                   | `1` enables `POST /reset` (test and demo systems only; `start.py` sets it).                                                               |
| `ADMIN_IDENTITY_API_URL`                                    | Admin & Identity base URL for `GET /auth/check` (`identity` mode).                                                                        |
| `ACCOUNTING_READ_PERMISSION`, `ACCOUNTING_WRITE_PERMISSION` | Defaults `accounting:invoices:read`, `accounting:invoices:write`; set them to `invoices:read`, `invoices:write` (`identity` mode).        |
| `LOGISTICS_API_URL`, `LOGISTICS_API_TOKEN`                  | The Logistics API and Accounting's service token for `POST /shipments`.                                                                   |

## Public contract

**In the shared app** ([contract/openapi.yaml](contract/openapi.yaml), field names of the shared Prisma schema, money in cents with VAT included):

| Interface                                                                 | Who uses it                     | What it does                                                                                                                                                                            |
| ------------------------------------------------------------------------- | ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `receivePaidOrder(paidOrder)` from `@/features/accounting/server`         | Storefront, after payment       | The hand-over: Storefront passes the paid order; Accounting checks it, creates the invoice and books the payment in one step. `{ ok, data }` or `{ ok: false, status, code, message }`. |
| `POST /api/v1/accounting/invoices`                                        | Accounting staff, tools         | The same over HTTP. 201; 409 already invoiced; 422 invalid or totals differ; 503 service down.                                                                                          |
| `getInvoiceForOrder(orderId)`, `GET /api/v1/accounting/invoices?orderId=` | Storefront's order page, step o | The invoice of one order; 404 / empty list = none (step l).                                                                                                                             |
| `getInvoice(invoiceId)`, `GET /api/v1/accounting/invoices/{invoiceId}`    | CRM, Storefront                 | Lines, payments with reference, seller payouts, shipment state.                                                                                                                         |
| `listInvoices({ customerId, paymentStatus })`                             | CRM, Analytics                  | Invoice summaries.                                                                                                                                                                      |
| `paidOrderSchema`, `examplePaidOrder`, types from `@/features/accounting` | Storefront                      | Client-safe: the exact rules and the documented example.                                                                                                                                |

The paid order: `orderId`, `customerId`, `currency`, `lines[]` (`orderLineId`, `productName`, `variantLabel`, `quantity`, `unitPriceMinor`, `taxRateBasisPoints`, optional `taxMinor`, `discountMinor`, `promotionId`, `sellerId`, `commissionBasisPoints`), `shippingMinor`, `shippingMethod`, optional `shippingAddress`, `totals` (`taxTotalMinor`, `grandTotalMinor`) and `payment` (`paymentId`, `status: CONFIRMED`, `amountMinor`, `provider`, `providerReference`, `confirmedAt`). The full example is on `/docs/accounting`.

**Rules.**

- VAT per line after the line's discount: gross × rate / (100 + rate), rounded half up; totals are the sum of the lines. The invoice is binding, so a different `taxMinor`, `taxTotalMinor` or `grandTotalMinor` → 422 and nothing is created.
- Discounts are taken as Marketing stored them (`OrderDiscountAllocation.amountMinor`), never recalculated.
- Shipping is invoiced as its own line at 19 %.
- Commission = line total after discount × the seller's rate / 10000, rounded half up; payout = sold − commission. Accounting pays nobody.
- The payment amount must equal the grand total (no partial payments).

**Accounting service** ([api/stufe4/openapi.yaml](api/stufe4/openapi.yaml) 0.5.0, base URL `http://localhost:8003`, snake_case): `POST /invoices` (with `payment` and `totals` since 0.5.0), `POST /invoices/{invoice_id}/payments`, `GET /invoices`, `GET /invoices/{invoice_id}`, `POST /invoices/{invoice_id}/credit-notes`, `POST /invoices/{invoice_id}/shipment`, `POST /reset`, `GET /health`. The MCP server in `api/stufe4/` exposes the same operations to agents.

**Authorization.** The workspace and routes use Admin & Identity's `checkShopPermission`: viewing needs `invoices:read`, creating needs `invoices:write`. Staff get both through the `accountant` role (granted on `/admin/users`, see the [permission catalogue](../admin-identity/README.md#permission-catalogue)); customers never hold them. `receivePaidOrder` is a server function: Storefront calls it from its own server code after confirming the payment, to hand the order over; it creates nothing itself. The service accepts only the app's service token in `token` mode.

**Errors.** The shared envelope `{ "error": { "code", "message", "fieldErrors"? } }`.

| HTTP      | Code                            | When                                                                                      |
| --------- | ------------------------------- | ----------------------------------------------------------------------------------------- |
| 422       | `VALIDATION_ERROR`              | Invalid field, or VAT, totals or the paid amount differ from the invoice; nothing created |
| 409       | `CONFLICT`                      | The order already has an invoice, or the payment was already booked                       |
| 404       | `NOT_FOUND`                     | Unknown invoice                                                                           |
| 401 / 403 | `UNAUTHENTICATED` / `FORBIDDEN` | Not signed in, or without `invoices:read` / `invoices:write`                              |
| 503       | `ACCOUNTING_UNAVAILABLE`        | The service is down or refused the app's token                                            |
| 502       | `ACCOUNTING_BAD_RESPONSE`       | The service sent an answer the app cannot read                                            |

## Data and integrations

The [canonical shop schema](../../../prisma/schema.prisma) has the Accounting tables `Invoice`, `InvoiceLine`, `Payment` and `Refund` ([commerce guide](../../../docs/commerce/README.md)). Today the service keeps invoices in memory; the paid order already uses the canonical names, so moving the storage to `Invoice` / `InvoiceLine` changes no caller.

| Paid order / invoice                                    | Canonical source or target                                                                                               |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `orderId`, `customerId`, `shippingMinor`, `totals`      | `Order` (`id`, `customerId`, `shippingMinor`, `taxTotalMinor`, `grandTotalMinor`)                                        |
| `lines[]`                                               | `OrderLine` (`id`, `productName`, `variantLabel`, `quantity`, `unitPriceMinor`, `taxRateBasisPoints`, `taxMinor`)        |
| `discountMinor`, `promotionId`                          | `OrderDiscountAllocation.amountMinor`, `OrderDiscount.promotionId` (written by checkout; Marketing writes no order data) |
| `payment`                                               | `Payment` (`id`, `status` `CONFIRMED`, `amountMinor`, `provider`, `providerReference`, `confirmedAt`)                    |
| invoice (`INV-<order ID>`, net, VAT, gross)             | `Invoice` (`number`, `netMinor`, `taxMinor`, `grossMinor`), one per order                                                |
| invoice line (`description`, VAT rate, net, VAT, gross) | `InvoiceLine` (`description`, `taxRateBasisPoints`, `netMinor`, `taxMinor`, `grossMinor`, `orderLineId`)                 |
| line commission, seller payouts                         | no canonical column yet: needs `Seller.commissionBasisPoints` (Marketplace) and commission columns on `InvoiceLine`      |
| credit notes                                            | no canonical table yet (an extension, see the commerce guide)                                                            |
| shipment request                                        | Logistics `POST /shipments` ([Logistics README](../logistics/README.md)); the shipment row belongs to Logistics          |

| Depends on       | For                                         |
| ---------------- | ------------------------------------------- |
| Storefront       | The paid order with its confirmed payment   |
| Marketing        | The stored promotion discount, via checkout |
| Marketplace      | The seller's commission rate                |
| Admin & Identity | Sessions and the accounting permissions     |
| Logistics        | Shipments                                   |

Consumers are Storefront, CRM and Analytics (invoice reads).

## Verification

| Command                                            | Covers                                                                                                                                                               |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm test` (`src/features/accounting/tests/`)     | Paid-order rules, mapping to the service, service client (token, errors, unreachable), permission check and demo switch, API routes                                  |
| `pnpm lint`, `pnpm typecheck`                      | The Next.js part                                                                                                                                                     |
| `python -m pytest` (from `api/`; not in CI yet)    | Rules (VAT, pack price, promotion discount, order and payment IDs, binding VAT and totals, commission, paid order in one call), API, token mode, reset, MCP, secrets |
| `python -m pytest frontend/tests`                  | Playwright, the week 6 invoice pages                                                                                                                                 |
| `ERP_SYSTEM_TESTS=1 python -m pytest tests/system` | Story steps f, k, l and o against the running service (resets it)                                                                                                    |

Known limits:

- in-memory storage in the service;
- invoice IDs are `INV-<order ID>`; the canonical `Invoice.id` is a separate cuid;
- commission is computed but not paid out, and credit notes do not change it yet.
