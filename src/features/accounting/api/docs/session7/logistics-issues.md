# Differences found when connecting to the real Logistics API (for the Logistics team)

Found by Accounting on 2026-11-24, against `rohit4242/shop-solution` `main` (`f5e73bc`). `feat/logistics/week7` was merged in PR #17 and deleted. `src/features/logistics/` on `main` is identical to that merge (`aabd04d`). Contract copy: `contracts/logistics/openapi.yaml` (1.3.0, unchanged). API started with the command from `INTEGRATION.md`:
`python -m uvicorn demo_api:app --app-dir src/features/logistics/api --host 127.0.0.1 --port 8000`
Our Accounting token was their `LOGISTICS_ACCOUNTING_TOKEN`.

## 1. Authentication is enforced but not in the contract

- `openapi.yaml` 1.3.0 has no `securitySchemes`, no `security` requirement (only `security: []` on `/shipping/methods`) and no `401`/`403` response on any operation.
- `demo_api:app` needs a Bearer token on every `/shipments…` route. Without one it answers `401 {"error":{"code":"UNAUTHENTICATED",…}}`.
- With the Accounting token it allows only `POST /shipments`. `GET /shipments/{shipmentId}` answers `403 {"error":{"code":"FORBIDDEN",…}}`.
- `flow.md` (both copies) says contract 1.3.0 has "Bearer token that may only create shipments". That is not in `openapi.yaml`.

**Please:** add a bearer `securitySchemes` entry, the `security` requirement, and `401`/`403` responses (with the per-token roles) to `openapi.yaml`, and raise the version.

## 2. Their MCP server cannot talk to the API that runs on port 8000

- `mcp_server.py` sends no `Authorization` header. Per `INTEGRATION.md` it talks to the unauthenticated `erp_logistics_api:app`.
- Their `docs/session7/servers.json` (and ours) points it at `http://localhost:8000`. `INTEGRATION.md` starts the protected `demo_api:app` on that same port.
- Result: every shipment tool of the MCP server gets `401` (only `list_shipping_methods` works). Two different apps are documented for the same port.

**Please:** say which app runs on 8000 for the stage 6 agent. Then either give the MCP server a token (from its environment, read-only role for `--read-only`) or document a separate port for the unauthenticated app.

## For Accounting (our side, not changed)

`tests/contract/test_get_shipment_by_id_if_in_contract` and `tests/contract/test_flow_e2e_live.py` read `GET /shipments/{id}` with our Accounting token. The agreed role (flow.md) allows that token only to create shipments, so both get `403` from `demo_api`. The tests were not changed. Decide with Logistics whether Accounting gets read access or the tests read the shipment another way.
