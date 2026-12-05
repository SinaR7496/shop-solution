# Logistics API

This folder holds the Logistics module's API. Logistics turns paid orders into shipments and tracks them until delivery, return or cancellation. It contains:

- a FastAPI service with in-memory data,
- an MCP server (a tool interface for AI agents) that sits in front of that API,
- automated tests,
- an OpenAPI contract, version **0.3.0-draft**.

**Status: draft.** The contract is not yet approved by the Storefront team. See `CONTRACT_REVIEW.md`.

## Files

| File                           | What it is                                                                                     |
| ------------------------------ | ---------------------------------------------------------------------------------------------- |
| `openapi.yaml`                 | The API contract (5 operations, schemas, error codes).                                         |
| `erp_logistics_api.py`         | The FastAPI app. Serves the contract and holds the data in memory.                             |
| `shipment_rules.py`            | The business rules: allowed status changes, retries, idempotency, stale updates.               |
| `mcp_server.py`                | MCP server with 5 tools. Each tool makes one HTTP call to the API. It has no rules of its own. |
| `requirements.txt`             | Pinned Python dependencies.                                                                    |
| `CONTRACT_REVIEW.md`           | Review notes from the contract talks with Storefront, with open questions.                     |
| `tests/test_api.py`            | API tests. Every response is checked against the contract schemas.                             |
| `tests/test_shipment_rules.py` | Unit tests for the status rules.                                                               |
| `tests/test_mcp_server.py`     | Tests that start the real MCP server and call it over stdio.                                   |

## Setup and start

Run all commands from this folder.

Create the virtual environment and install the dependencies:

- PowerShell: `python -m venv .venv ; .\.venv\Scripts\Activate.ps1 ; pip install -r requirements.txt`
- Bash: `python -m venv .venv && source .venv/bin/activate && pip install -r requirements.txt`

### Start the API

```
uvicorn erp_logistics_api:app --port 8000
```

The interactive documentation is at http://localhost:8000/docs. Every request is logged in this terminal.

### Start the MCP server

- `python mcp_server.py` runs it over stdio.
- `mcp dev mcp_server.py` starts the MCP Inspector. This needs Node.js.

The MCP server reads the API address from the environment variable `LOGISTICS_API_BASE_URL`. The default is `http://localhost:8000`. Against the token adapter (`demo_api.py`), also set `LOGISTICS_API_TOKEN`; the server then sends it as a bearer token.

### Run the tests

```
pytest tests -q
```

The tests start their own API and MCP server, so you do not need to start them first.

### Run the agent (Part 4)

Start the API first, then run `python agent_run.py --out transcript.txt` in a second terminal. It starts the MCP server itself, gives its tools to a language model, and runs four prompts (happy path, error case, several steps, and one extra "forbidden step" prompt). Use `--prompt "text"` to run one prompt of your own. It reads these environment variables:

- `LLM_API_KEY` (falls back to `CHAT_AI_API_KEY`)
- `LLM_BASE_URL` (default `https://chat-ai.academiccloud.de/v1`; any OpenAI-compatible endpoint works)
- `LLM_MODEL` (a model that supports tool calls)

Never put a key in a file. Set it as an environment variable, for example in PowerShell `$env:CHAT_AI_API_KEY="..."`.

## The 5 operations

From `openapi.yaml`:

- `createShipment`: `POST /shipments`. Creates a shipment for a paid order.
- `listShipments`: `GET /shipments`. Lists shipments, optionally filtered by order, customer or status, in pages.
- `getShipment`: `GET /shipments/{shipmentId}`. Returns one shipment.
- `applyStatusUpdate`: `POST /shipments/{shipmentId}/status-updates`. Applies a status reported by the carrier.
- `getShipmentEvents`: `GET /shipments/{shipmentId}/events`. Returns the status history of one shipment, oldest first.

Ids: an order id looks like `O-1001`, a shipment id like `S-2001`. They are different things. `trackingNumber` is a carrier reference, not a shipment id. Order ids are `O-` plus digits from the Storefront (short ids like `O-1` are fine) or `M-` plus digits from the Marketplace. Errors always have the shape `{"error": {"code": "...", "message": "..."}}`, including unknown routes (`NOT_FOUND`), wrong methods (`METHOD_NOT_ALLOWED`) and unexpected errors (`INTERNAL_ERROR`).

## Business rules

From `shipment_rules.py`:

- **Allowed status changes are direct steps only.**
  - CREATED to LABEL_CREATED or CANCELLED.
  - LABEL_CREATED to IN_TRANSIT or CANCELLED.
  - IN_TRANSIT to OUT_FOR_DELIVERY.
  - OUT_FOR_DELIVERY to DELIVERED or DELIVERY_FAILED.
  - DELIVERY_FAILED to OUT_FOR_DELIVERY, IN_TRANSIT or RETURNED.
  - DELIVERED, RETURNED and CANCELLED are final. No change is allowed after them.
  - Any other change is rejected with `INVALID_TRANSITION`.
- **Third failed delivery returns the shipment.** Each DELIVERY_FAILED adds one to `failedAttempts`. At the third, the shipment moves to RETURNED automatically. That update produces two events: the failure, then the return.
- **Repeated updates are idempotent.** If an update repeats an observation that was already applied (same status and same `occurredAt`), nothing changes and the response has no events, even if newer updates came in between.
- **Stale updates are rejected.** A new observation whose `occurredAt` is earlier than the shipment's last update is rejected with `STALE_EVENT`. The repeat check runs before this check.
- **Timestamps must be UTC** in the form `2026-11-10T09:00:00.000Z`. Other forms are rejected with `VALIDATION_ERROR`.
- **Carrier and tracking number are set at creation.** STANDARD gets DHL and EXPRESS gets UPS. The tracking number has the form `TRK-` plus the digits of the shipment id. Both are simulated.

## Assumptions and open points

- **The contract is not approved.** Storefront has not confirmed version 0.3.0-draft. Open questions are listed in `CONTRACT_REVIEW.md`. Among them: who creates the order id, who confirms payment, and whether `shippingMethod` will be sent in uppercase.
- **One shipment per order.** The API enforces this with `ORDER_ALREADY_HAS_SHIPMENT`. Split orders are not supported.
- **Carrier and tracking number are simulated.** Logistics picks the carrier from the shipping method, and the tracking number is assigned at creation. No real carrier is called.
- **`attemptCount` is a proposal.** It appears only in the outbound event. It needs partner approval.
- **Data is lost on restart.** Everything is held in memory.
- **No authentication.** Anyone who can reach the API can call it.
