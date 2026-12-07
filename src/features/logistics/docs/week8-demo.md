# Logistics demo, week 8 (about 5 minutes)

Logistics leads steps **g** (shipping order with tracking) and **l** (too many items). It takes part in b, c and f. The
numbers below are from a rehearsal in Google Chrome 158 from a fresh start.

## Before the demo

1. `pnpm install --frozen-lockfile`, then in the repo root `python scripts/logistics-demo.py` (Python 3.12 with
   `requirements-logistics.txt`). Next.js may stop once with a notice: start the same command again.
2. Open `http://127.0.0.1:3000/logistics`. **Restarting the launcher is the reset:** shipments and stock live in memory.
3. Record the whole run once with the screen recorder as the fallback. Keep the screenshots of the rehearsal next to it.
4. Keep a second terminal ready for the final test run (see the end).

## What to show

| Step | You do                                                                                                          | You say                                                                       | Expected on screen                                                                          |
| ---- | --------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| a    | Sign in once as `staff@logistics.demo` / `logistics-demo`                                                       | One login. No second login in the whole story.                                | "Signed in as staff@logistics.demo"                                                         |
| c    | Stock panel: **Use demo stock**                                                                                 | Stock is held in Logistics, not in the catalog.                               | M1: on hand 10, available 10. AA: on hand 50, available 50.                                 |
| f    | Stock order ID `O-1001`, product `AA`, quantity `4`, **Reserve stock**                                          | A pack of 4 batteries takes 4 single units. It is not 4 times a single price. | "Reserved 4 of AA for O-1001." AA: reserved 4, available 46.                                |
| g    | **Use demo paid order**, Order ID `O-1001`, **Create shipment**; then report `LABEL_CREATED`, then `IN_TRANSIT` | Storefront sees tracking and status. Stock leaves when the carrier has it.    | Shipment `S-2001` with a `TRK-` number. After **Refresh stock**: AA on hand 46, reserved 0. |
| l    | Order ID `O-1003`, product `M1`, quantity `11`, **Reserve stock**                                               | More than the 10 in stock. Clear error, no reservation, nothing changed.      | "Not enough stock. Nothing was reserved. ..." M1 still 10/0/10.                             |

Steps l and m are part of the product: after l, hand over to CRM for m (the ticket for the failed purchase).

## Hand-over to other modules (say it, show it in the API docs)

Open `http://127.0.0.1:8000/docs` for the contract 1.4.0. Storefront reserves with `POST /stock/reservations` and
releases with `POST /stock/reservations/{orderId}/release`. Accounting calls `POST /shipments`. Both use service
tokens, tested in `tests/test_partner_access.py`.

## End: run the tests once and show the result

```
cd src/features/logistics/api
python -m pytest -q tests --ignore=tests/system
LOGISTICS_ALLOW_RESET=1 python -m uvicorn erp_logistics_api:app --port 8000     # second terminal
ERP_SYSTEM_TESTS=1 python -m pytest tests/system -v -rs
```

Expected: 225 passed, 1 skipped (a partner-API test that needs a partner's running API); system tests 6 passed, 1 skipped
(the skipped one is the 401 case, which needs the token adapter). Browser tests:
`python -m pytest tests/e2e/test_logistics.py` and, in its own run, `tests/e2e/test_logistics_stock.py`.

## Be honest about

- Storefront's checkout is still mock data, so in this demo the Stock panel plays Storefront's reserve call.
- The Logistics service checks the shared login session against Admin & Identity (`LOGISTICS_IDENTITY_URL`), tested with a
  stub that follows their contract. It needs the permission names `logistics:shipments:read`, `logistics:shipments:write`,
  `logistics:stock:read` and `logistics:stock:write` in Admin & Identity; until then session mode refuses every staff
  session. Not tested against the real service.
- Open class decision: who owns stock (Marketplace's `InventoryBalance` also models it). We propose the Logistics API.
