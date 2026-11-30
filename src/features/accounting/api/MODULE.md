# Accounting Module

## Purpose

Accounting turns each Storefront order into exactly one invoice with German VAT, books payments against invoices and turns accepted returns into credit notes. It never moves real money. Built: invoices, payments, credit notes (rules, API, UI). Not built yet: ledger, refunds, seller payouts.

## Structure

- `accounting/`: the rules. `models.py` (frozen dataclasses), `invoices.py`, `credit_notes.py`.
- `stufe4/`: the API `erp_accounting_api.py` (FastAPI, in-memory, port 8003; Logistics uses 8000), its contract `openapi.yaml`, the MCP server and the stage 4 agent.
- `frontend/`: design system `DESIGN.md` + `tokens.css`; our pages in `modules/accounting/` (plain HTML/JS, port 5500).
- Tests: `tests/test_<module>.py` (pytest); browser tests in `frontend/tests/` (Playwright). Specs: `specs/<feature>/`, UI spec `specs/ui/ui-spec.md`. Skills: `.claude/skills/`.
- Run: `python start.py` (API + pages), `python -m pytest`, `python -m pytest frontend/tests`.

## Interfaces

- `stufe4/openapi.yaml` (0.3.0, changelog `stufe4/CHANGELOG.md`) is the source of truth for every request and response. Change it only with the neighbouring team (Marketplace); additions raise the minor version.
- From Storefront, order: `order_id`, `customer_id`, `currency`, `items[]`: `product_id`, `seller_id`, `quantity`, `unit_price_net_minor`, `discount_net_minor`, `vat_category` (`standard`|`reduced`).
- Invoice: `invoice_id`, `order_id`, `currency`, `net_total_minor`, `vat_total_minor`, `gross_total_minor`, `payment_status` (`open`|`paid`|`refunded`), `lines[]`: `product_id`, `quantity`, `net_minor`, `vat_rate_percent`, `vat_minor`, `gross_minor`.
- Returns and credit notes: `specs/credit-notes/`. Pages: `specs/ui/ui-spec.md`.
- Week 8 (demo story, `specs/story-week8/spec.md`): orders may be VAT-inclusive (`prices_include_vat: true`, `unit_price_gross_minor` / `discount_gross_minor`, the shop's convention; VAT = gross × rate / (100 + rate) half up per line) or net as before, never mixed; items may carry `packaging_unit` (price = the unit's price, never multiplied by us) and `promotion_id` (needs a discount); invoices show `payments[]` and `discount_total_minor`; errors also carry `error: {code, message}`. `POST /reset` (only with `ACCOUNTING_ENABLE_RESET=1`). One login: `ACCOUNTING_AUTH_MODE=identity` checks the Admin & Identity session (`stufe4/identity_client.py`, permissions `accounting:invoices:read` / `accounting:invoices:write`, configurable). Story data in `tests/story_data.py`; system tests `tests/system/` (need `ERP_SYSTEM_TESTS=1`); agent scenarios `scenarios/scenarios.yaml` + `stufe6/scenario_runner.py`.
- To Logistics (session 7, `docs/session7/flow.md`): after a payment, `POST /shipments` on the Logistics API (port 8000) with `orderId` = Storefront's order ID (`O-123456` for our `ORD-123456`, same number), `customerId`, `paymentStatus: "PAID"`, `shippingAddress` (camelCase), `shippingMethod` (STANDARD|EXPRESS), `paymentReference`. Rules in `accounting/shipments.py`, HTTP in `stufe4/logistics_client.py`. Their contract: `contracts/logistics/openapi.yaml`. If their API does not match their contract, stop and report it; never adapt our code silently.

## Rules for every task

- Money: `int` cents in `*_minor` fields plus `currency`; never `float`. Percents are whole numbers (`19`, not `0.19`). VAT: `standard` 19 %, `reduced` 7 %. The shared shop database stores the rate as basis points (`1900`) and the shop's prices include VAT.
- `net_minor` = `unit_price_net_minor` × `quantity` − `discount_net_minor` (discount per line). Percent amounts per line with `Decimal` + `ROUND_HALF_UP`, never `round()`. Totals = sum of lines.
- Invalid input → `ValueError`, never `None` or a silent default. The API turns it into 422 (404 unknown, 409 conflict).
- Business rules live in `accounting/` and the API only. The MCP server only translates; the pages only call our API, use only fields and operations named in the UI spec and only `tokens.css` variables.
- Python 3.9+, type hints, `snake_case`, field names exactly as above.
- IDs: `ORD-`, `INV-`, `CN-`, `PAY-`, `RET-` (from Logistics). `INV-` + order number, e.g. `ORD-1042` → `INV-1042`; credit notes `CN-1042-1`.
- Tests: pytest. Use the `accounting-tests` skill before writing tests. Never change a test to make code pass.

## Pitfalls

- Order ≠ invoice ≠ credit note ≠ payment: check ID prefixes. `/invoices/{invoice_id}` needs `INV-…`, never `ORD-…`. One invoice per order; invoices are never changed, a return creates a credit note.
- Input `items[]` ≠ output `lines[]`; input `vat_category` ≠ output `vat_rate_percent`. Net = without VAT, gross = with VAT.
- `ledger.py`, `payments.py` and `payouts.py` do not exist yet; their rules are in `specs/backlog.md`.
- Our fields are snake_case, Logistics' are camelCase: map only in `build_shipment_request`. A failed shipment never undoes a payment.
- Secrets (`LOGISTICS_API_TOKEN`, `CHAT_AI_API_KEY`, `ACCOUNTING_SESSION_TOKEN`) only in `.env`; never in code, docs, tests or prompts.
- `POST /reset` deletes everything: never enable it on a shared system with real data, and never expose it as an MCP tool.
