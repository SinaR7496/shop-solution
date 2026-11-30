# Logistics system tests

These tests call a running Logistics API over HTTP. They are skipped unless you
set `ERP_SYSTEM_TESTS=1`.

## Run

1. Start the API in `src/features/logistics/api` (reset must be enabled):

   ```
   LOGISTICS_ALLOW_RESET=1 python -m uvicorn erp_logistics_api:app --port 8000
   ```

2. In another terminal, in the same folder:

   ```
   ERP_SYSTEM_TESTS=1 python -m pytest tests/system -v -rs
   ```

`LOGISTICS_API_URL` sets the API address. Default: `http://localhost:8000`.

Step a (no login session, 401): start the demo adapter instead, with
`LOGISTICS_API_TOKEN=tok LOGISTICS_ALLOW_RESET=1 python -m uvicorn demo_api:app --port 8001`
(plus `LOGISTICS_ACCOUNTING_TOKEN` and `LOGISTICS_STOREFRONT_TOKEN`, all different), then run the tests with
`LOGISTICS_API_URL=http://localhost:8001 LOGISTICS_API_TOKEN=tok`. Without a token that one test is skipped.

Agent runs (level 3 with an agent, needs `LLM_API_KEY` and `LLM_MODEL`, see the top of `agent_story_runs.py`):
`python agent_story_runs.py --runs 5 --out evidence/agent_story_runs.txt`.

Each step test resets the API and sets up its own data (`POST /reset`), so the
tests do not depend on each other or on the order they run in.

## Steps covered

| Step | What                    |
| ---- | ----------------------- |
| b    | Dimensions of the items |
| c    | Stock                   |
| f    | Stock part of the order |
| g    | Tracking                |
| l    | Too many items          |

Level 3 is `test_story_logistics.py::test_story_in_order`. It runs the Logistics
steps in story order.

Steps of other teams need their APIs. They are not covered here.
