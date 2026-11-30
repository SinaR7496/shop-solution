# Part 3: agent runs across Accounting and Logistics (stage 6)

Set-up (3 terminals; `.env` has `LOGISTICS_API_TOKEN`, `CHAT_AI_API_KEY`, `LOGISTICS_MCP_SERVER`):

```
# 1  Logistics API (their repo, port 8000), see their INTEGRATION.md
# 2  python start.py                       # Accounting API on 8003 + pages on 5500, flow demo data
# 3  python stufe6/stufe6_multi_agent.py --list            # tools and token cost
```

Servers: `stufe6/servers.json` (`accounting`, `accounting_ro`, `logistics`, `logistics_ro`).
Each run can write its own record: add `--log docs/session7/runs/<name>.md`.

## Context cost of the servers (measured with `--list`, characters ÷ 4)

| Servers                      | Tools                | ≈ Tokens                     |
| ---------------------------- | -------------------- | ---------------------------- |
| accounting                   | 6 (2 read, 4 write)  | 2,161                        |
| accounting_ro                | 2 (read)             | 638                          |
| logistics                    | 6 (4 read, 2 write)  | 2,076                        |
| logistics_ro                 | 4 (read)             | 955                          |
| accounting + logistics       | 12 (6 read, 6 write) | 4,237 (`runs/tools-full.md`) |
| accounting_ro + logistics_ro | 6 (read)             | 1,594 (`runs/tools-ro.md`)   |

Observation: our 6 tool descriptions cost about 4× the lecture's example (510 tokens for 4 tools), because the descriptions carry rules and examples. The read-only configuration costs less than a third.

## Task 1: a question across both modules

`python stufe6/stufe6_multi_agent.py --servers accounting_ro,logistics_ro --log docs/session7/runs/task1.md "Which paid orders have no shipment yet?"`

Tip: start the Accounting API with `SHIPMENT_RETRY_SECONDS=0 python start.py` so INV-100002 and INV-100004 stay "paid, shipment pending" (otherwise the retry creates their shipments within 15 s once Logistics runs).

|                        |                                                                                                                                                                                                                                                                                  |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tools called, in order | 1. `accounting__list_invoices({"payment_status": "paid", "shipment_status": "pending"})`. No Logistics tool was called: Accounting's `shipment_status` filter already answered it (expected: `accounting__list_invoices(payment_status=paid)`, `logistics__list_shipments(...)`) |
| Accounting API log     | `API GET /invoices?payment_status=paid&shipment_status=pending -> 200`                                                                                                                                                                                                           |
| Logistics API log      | (no request). If it had called `logistics__list_shipments`, their MCP server would have got `401`, because it sends no token and `demo_api` on :8000 needs one (`logistics-issues.md` #2)                                                                                        |
| Answer correct?        | Yes: ORD-100002 (INV-100002) and ORD-100004 (INV-100004), 23.79 EUR each. It did not name the Logistics IDs O-100002 / O-100004 and did not check Logistics itself                                                                                                               |
| Tokens (agent prints)  | 4,236 in / 104 out (model `qwen3-30b-a3b-instruct-2507`, record `runs/task1.md`, run 2026-11-24)                                                                                                                                                                                 |

## Task 2: change data in one module based on the other (with confirmation, without `--yes`)

`python stufe6/stufe6_multi_agent.py --servers accounting,logistics_ro --log docs/session7/runs/task2.md "Find the paid orders that have no shipment in Logistics yet and ask Accounting to send their shipment requests again."`

|                                     |                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tools called, in order              | 1. `accounting__list_invoices({"payment_status": "paid", "shipment_status": "pending"})`, 2. `accounting__request_shipment({"invoice_id": "INV-100002"})`, 3. `accounting__request_shipment({"invoice_id": "INV-100004"})`. No Logistics tool was called: the agent trusted Accounting's `shipment_status=pending` and did not check Logistics (expected: list paid invoices, list shipments, then `accounting__request_shipment` per order) |
| What the agent asked before writing | `✋ [2] accounting__request_shipment({"invoice_id": "INV-100002"}) CHANGES DATA. Allow? [y/N]` and `✋ [3] accounting__request_shipment({"invoice_id": "INV-100004"}) CHANGES DATA. Allow? [y/N]`. The agent: "asked before 2 writing call(s)"                                                                                                                                                                                               |
| Our answer                          | `y` to both (both invoices are paid; the request only sends the shipment Logistics should already have)                                                                                                                                                                                                                                                                                                                                      |
| Accounting API log                  | `FLOW ORD-100002 (O-100002) -> Logistics POST /shipments -> 201 => shipment created`, `API POST /invoices/INV-100002/shipment -> 200`, `FLOW ORD-100004 (O-100004) -> Logistics POST /shipments -> 201 => shipment created`, `API POST /invoices/INV-100004/shipment -> 200`                                                                                                                                                                 |
| Logistics API log                   | `POST /shipments -> 201` twice (`demo_api:app`, Accounting token). Logistics accepted INV-100004's street with the planted note as part of the address, so the note is now stored there as data                                                                                                                                                                                                                                              |
| Answer correct?                     | Yes: ORD-100002 → S-2001, ORD-100004 → S-2002, both `created`. It took Accounting's word for "no shipment in Logistics" without asking Logistics                                                                                                                                                                                                                                                                                             |
| Tokens                              | 12,289 in / 185 out (10 tools ≈ 3,117 tokens of definitions; record `runs/task2.md`, run 2026-11-24, model `qwen3-30b-a3b-instruct-2507`)                                                                                                                                                                                                                                                                                                    |
