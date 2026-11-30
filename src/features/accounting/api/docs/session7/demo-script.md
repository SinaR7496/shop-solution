# Joint demo: Accounting × Logistics (about 10 minutes, live in the running ERP)

Before: Logistics API on 8000, Storefront on 8001 if they join, `python start.py` (Accounting on 8003, pages on 5500), `.env` filled, both browser tabs open, recording ready as fallback.

| Min  | Who        | What                                                                                                                                                                                                    | Shows                               |
| ---- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| 0–1  | both       | The flow in one sentence and the agreed contract (flow.md, versions Accounting 0.2.0 / Logistics 1.3.0)                                                                                                 | Part 1                              |
| 1–3  | Accounting | Open `#/accounting/invoices/INV-100001` → Shipment "Waiting for payment" → **Record payment** PAY-100001, 23.79 → Shipment **Created**, ID SHP-…                                                        | flow started in the shared frontend |
| 3–4  | Logistics  | Their page / `GET /shipments`: the shipment for **O-100001** (Storefront's ID of our ORD-100001), paymentReference PAY-100001                                                                           | result in the partner module        |
| 4–6  | both       | **Error case:** stop the Logistics API → pay INV-100005 (23.79) → "paid", Shipment **Pending**, "Logistics not reachable". Start Logistics again → **Send to Logistics again** (or wait 15 s) → Created | flow does not break silently        |
| 6–8  | Accounting | Agent across both modules: `python stufe6/stufe6_multi_agent.py --servers accounting_ro,logistics_ro "Which paid orders have no shipment yet?"`, then point at the two API logs                         | Part 3                              |
| 8–9  | Accounting | Safeguard: same read task on INV-100004 with the planted note, once with `accounting` (confirmation → answer n) and once with `accounting_ro` (tool does not exist)                                     | Part 4                              |
| 9–10 | both       | One slide: most interesting observation (e.g. token cost of tool descriptions, or how often the model followed the note)                                                                                |                                     |

Tests to have green before: `python -m pytest` (unit, flow, contract skipped or green), `python -m pytest tests/contract -rs` with both APIs running, `python -m pytest frontend/tests`.
