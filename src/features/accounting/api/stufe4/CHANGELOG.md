# Accounting API contract (`stufe4/openapi.yaml`): changelog

## 0.5.0 (week 8, Storefront sends the paid order), additions only, no breaking change

Anyone who uses 0.4.0 keeps working unchanged. Why: the repo owner assigned checkout, orders and payments to Storefront, which sends Accounting the order once the payment is confirmed (`docs/session8/decisions.md`, decision 8).

- **Paid order in one call:** `POST /invoices` may carry `payment` (`payment_id`, `amount_minor`, optional `currency`, `provider`, `provider_reference`, `confirmed_at`). The invoice is created with status `paid` and the payment is listed in `payments[]`. Amount different from the invoice gross → 422; payment ID already booked → 409. Nothing is created in either case. With a shipping address the shipment request to Logistics starts at once, as after `POST /invoices/{id}/payments`.
- **Totals check:** optional `totals` (`tax_minor`, `gross_minor`): each must equal the invoice's total, else 422 and nothing is created.
- **Payment IDs:** `payment_id` accepts our `PAY-…` or the shared database's `Payment.id` (a cuid), also on `POST /invoices/{id}/payments`.
- **Descriptions:** an order item may carry `description` (1 to 200 characters); the invoice line shows it.
- **Service token:** `ACCOUNTING_AUTH_MODE=token` lets only the shared app's server call the API, with `Authorization: Bearer <ACCOUNTING_API_TOKEN>` (compared in constant time). The app checks the user's session itself. `GET /health` and `POST /reset` stay public as before.

## 0.4.0 (week 8, open decisions Accounting can take itself), additions only, no breaking change

Anyone who uses 0.3.0 keeps working unchanged. The reasons are in `docs/session8/decisions.md`.

- **Order IDs:** `order_id` also accepts the shared database's generated order ID (a cuid, e.g. `cm4x0k2a90000abcd1234efgh`), on `POST /invoices` and in the `GET /invoices?order_id=` filter. Such an order gets the invoice `INV-<that ID>`, and the same ID goes to Logistics. `ORD-…` works as before.
- **Binding VAT:** an order item may carry `tax_minor`, the VAT checkout showed. If it differs from Accounting's VAT for that line, the order is rejected with 422. The invoice is the binding tax document; the formula is VAT on the line after its discount, rounded half up per line.
- **Marketplace commission:** an order item with `seller_id` may carry `commission_basis_points` (the seller's rate at purchase, 1200 = 12 %).
  - Invoice line: `seller_id`, `commission_basis_points`, `commission_minor` = line gross after discount × rate / 10000, rounded half up.
  - Invoice: `seller_payouts[]` with `seller_id`, `gross_minor`, `commission_minor`, `payout_minor` (= gross − commission), one per seller, sorted.
  - Without a rate (as in 0.3.0) nothing is computed.

## 0.3.0 (week 8, the finished, tested ERP), additions only, no breaking change

Anyone who uses 0.2.0 keeps working unchanged.

- **New `GET /health`** (`getHealth`): needs no login.
- **New `POST /reset`** (`resetModule`): brings Accounting to a known test state.
  - Body: `{"dataset": "empty" | "demo" | "flow-demo"}`; the default is `empty`, the story's start state.
  - Exists only with `ACCOUNTING_ENABLE_RESET=1` (test and demo systems); otherwise 404.
  - It is not an MCP tool.
- **VAT-inclusive orders.** Shop prices include VAT (Marketplace 3.0.0), and Marketing's discounts are computed on them. So an order may now say `prices_include_vat: true` and send `unit_price_gross_minor` / `discount_gross_minor`.
  - Per line, Accounting extracts VAT = gross × rate / (100 + rate), rounded half up, and net = gross − VAT.
  - Default `false`: net prices exactly as in 0.2.0. A field of the other kind → 422.
  - `unit_price_net_minor` is now required only in net orders.
- **Order item:** optional `packaging_unit` (e.g. `pack-4`; the price is then the pack price) and `promotion_id` (Marketing's ID, at most 64 characters; only together with a discount above 0, otherwise 422).
- **Invoice line:** the price pair of the order's basis, `unit_price_net_minor` + `discount_net_minor` or `unit_price_gross_minor` + `discount_gross_minor`; the other pair is `null`. Also `packaging_unit` and `promotion_id`.
- **Invoice:** `prices_include_vat`, `discount_total_minor` (in the order's basis) and `payments[]` (`payment_id`, `amount_minor`, `currency`).
- **Errors:** they keep `detail` and also carry the shared envelope `error: {code, message}` (codes `VALIDATION_ERROR`, `NOT_FOUND`, `CONFLICT`, `UNAUTHENTICATED`, `FORBIDDEN`, `IDENTITY_UNAVAILABLE`).
- **Invoice summary:** `customer_id` and `discount_total_minor`.
- **`GET /invoices`:** new filters `customer_id` and `order_id`. `order_id` accepts our `ORD-…` or Storefront's `O-…`; an empty list means no invoice.
- **One login:**
  - New security schemes: the cookie `erp_access_token`, or `Authorization: Bearer` with the same session token.
  - With `ACCOUNTING_AUTH_MODE=identity`, every invoice operation checks Admin & Identity `GET /auth/check`: `accounting:invoices:read` for GET, `accounting:invoices:write` for POST. These are the names proposed in the shared `docs/authentication.md`, changeable with `ACCOUNTING_READ_PERMISSION` / `ACCOUNTING_WRITE_PERMISSION` until Admin & Identity confirms them.
  - Answers: 401 (no valid session), 403 (no permission), 503 (Identity not reachable).
  - Default `off`: no check, for local development.

## 0.2.0 (session 7)

Shipment flow with Logistics:

- On Order: `shipping_address`, `shipping_method`, `storefront_order_id`.
- On Invoice: `shipment`.
- `shipment_status` filter on `GET /invoices`.
- New `POST /invoices/{id}/shipment`.
- Port 8003.

## 0.1.0-draft (session 5)

Invoices, payments, credit notes.
