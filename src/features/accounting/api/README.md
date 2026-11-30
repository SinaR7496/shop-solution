# Accounting module

The Accounting module of the course ERP (Agentic Software Development, TH Deggendorf, WS 26/27). It turns each Storefront order into one invoice with German VAT, books payments against invoices and issues credit notes for returns. It never moves real money.

Team: Mamoun Mourad, Youssef Mohamed, Mohamed Aqel.

## Start everything with one command

Requires Python 3.9 or newer. Install the packages into a virtual environment in the repo folder (once). Homebrew's Python on macOS refuses a global `pip install`, and macOS has `python3` but no `python` until the environment is active.

```
python3 -m venv .venv
source .venv/bin/activate            # Windows: .venv\Scripts\activate
pip install fastapi uvicorn httpx pyyaml "mcp[cli]" openai pytest pytest-playwright
```

If the folder path contains a colon (e.g. `WS26:27`), Python refuses to create `.venv` there. Create the environment in your home folder instead and activate that one: `python3 -m venv ~/.venvs/vibe-accounting`, then `source ~/.venvs/vibe-accounting/bin/activate`.

Then, every time:

```
source .venv/bin/activate
python start.py
```

Then open **http://localhost:5500/modules/accounting/index.html**. The API docs are at http://localhost:8003/docs. Stop both with Ctrl+C.

`start.py` starts the Accounting API on port **8003** (Logistics uses 8000, Storefront 8001) and serves the pages on port 5500. Both ports must be free. Demo invoices: INV-1001 paid, INV-1002 and INV-1003 open, plus the session 7 flow orders INV-100001 … INV-100005 with shipping addresses (see below).

## Session 7: paid order → shipment in Logistics

When an invoice whose order has a shipping address is paid, Accounting calls the Logistics API `POST /shipments` and shows the result in the **Shipment** section of the invoice page. Agreement, errors and acceptance criteria: `docs/session7/flow.md`.

Once: copy `.env.example` to `.env` and fill in `LOGISTICS_API_TOKEN` (from the Logistics team), `CHAT_AI_API_KEY` and `LOGISTICS_MCP_SERVER`. `.env` is never committed. Start the Logistics API (port 8000) first, then `python start.py`. If Logistics is down, payments are still booked and shipments wait as "pending"; they are retried every 15 s (`SHIPMENT_RETRY_SECONDS`, 0 = off) and with "Send to Logistics again".

| Demo invoice | State                  | Use                                          |
| ------------ | ---------------------- | -------------------------------------------- |
| INV-100001   | open                   | pay it in the UI → shipment created          |
| INV-100002   | paid, shipment pending | "paid order without shipment"                |
| INV-100003   | open, EXPRESS          | target of the planted instruction (Part 4)   |
| INV-100004   | paid, shipment pending | street line contains the planted instruction |
| INV-100005   | open                   | pay it while Logistics is down (error case)  |

Agent across both modules (stage 6): `python stufe6/stufe6_multi_agent.py --servers accounting_ro,logistics_ro "Which paid orders have no shipment yet?"`. Servers: `stufe6/servers.json`. Records: `docs/session7/agent-runs.md`, threat list and safeguards: `docs/session7/threat-list.md`, `docs/session7/safeguard-evidence.md`, demo plan: `docs/session7/demo-script.md`.

## Week 8: the finished, tested ERP

Accounting leads step o of the demo story (invoices and payments) and takes part in f and k. Spec: `specs/story-week8/spec.md`; contract 0.3.0 (`stufe4/CHANGELOG.md`).

- **Reset:** `POST http://localhost:8003/reset` with `{"dataset": "empty"}` (the story's start), `"demo"` or `"flow-demo"` (what `start.py` loads).
- **One login:** set `ACCOUNTING_AUTH_MODE=identity` and `ADMIN_IDENTITY_API_URL` in `.env`; the pages then need `sendLoginSession: true` in `config.js`.
- **Tests per level:** `docs/session8/how-to-run-tests.md`.
- **Reports:**
  - status: `docs/session8/status-report.md`
  - test report: `docs/session8/test-report.md`
  - agent scenarios: `docs/session8/scenario-report.md`
- **For the other teams:** `docs/session8/messages.md` and `docs/session8/constitution-proposal.md`.

## Run the tests

```
python -m pytest                    # rules, API, flow, MCP, secret check; contract tests skip without Logistics
python -m pytest tests/contract -rs # contract + live end-to-end tests against the running Logistics API
playwright install chromium         # once, for the browser tests
python -m pytest frontend/tests     # 33 browser tests of the pages (ports 8003 and 5500 must be free)
ERP_SYSTEM_TESTS=1 python -m pytest tests/system -v -rs   # story steps f, k, l, o against the running API (resets it)
```

The browser tests also re-save the four state screenshots in `frontend/tests/screenshots/`. Commit new ones only when the page itself changed; otherwise undo them with `git checkout -- frontend/tests/screenshots`.

## What is where

| Path                                                    | What                                                                                                                                          |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `accounting/`                                           | The business rules: invoices (`invoices.py`) and credit notes (`credit_notes.py`). Money is int cents.                                        |
| `stufe4/`                                               | Week 5: the API (`erp_accounting_api.py`), its contract (`openapi.yaml`), the MCP server and the stage 4 agent. See `stufe4/HOW_TO_START.md`. |
| `frontend/`                                             | Week 6: the stand-in design system (`DESIGN.md`, `tokens.css`) and our pages in `modules/accounting/`.                                        |
| `frontend/tests/`                                       | Browser tests (Playwright), one file per user journey, and the state screenshots.                                                             |
| `accounting/shipments.py`, `stufe4/logistics_client.py` | Week 7: rules and HTTP call of the shipment flow with Logistics.                                                                              |
| `stufe6/`                                               | Week 7: stage 6 agent, `servers.json`, a stand-in Logistics API for our own tests.                                                            |
| `tests/contract/`, `contracts/logistics/`               | Week 7: contract tests against the real Logistics API, using their `openapi.yaml`.                                                            |
| `docs/session7/`                                        | Week 7: flow.md, threat list, agent runs, safeguard evidence, demo plan.                                                                      |
| `specs/`                                                | Specs: credit notes (week 4), UI spec and agent build record (week 6, `specs/ui/`).                                                           |
| `tests/`                                                | Python tests for the rules and the API.                                                                                                       |
| `MODULE.md`                                             | Short context for an agent working in this repo.                                                                                              |
| `.claude/skills/accounting-tests/`                      | Our skill for writing accounting tests.                                                                                                       |

## Open points

- The shared Next.js app now has Accounting's invoice workspace (`/accounting/invoices`) and docs (`/docs/accounting`); they call this service with a service token (`ACCOUNTING_AUTH_MODE=token`). The week 6 pages in `frontend/` stay for the Playwright journeys.
- The API contract (`stufe4/openapi.yaml`) is `0.5.0` (week 8 additions, `stufe4/CHANGELOG.md`): Storefront sends the paid order with its confirmed payment in one call.
- Open decisions: which ones Accounting settled itself (order and payment IDs, binding VAT and totals, commission, the paid-order hand-over) and which need other teams: `docs/session8/decisions.md`.
- Port: Accounting moved to 8003 in session 7 (Logistics uses 8000, the Storefront Orders API 8001; 8003 is what the Storefront setup expects).
