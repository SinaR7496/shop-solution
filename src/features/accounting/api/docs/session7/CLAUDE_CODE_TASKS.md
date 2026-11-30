# Instructions for Claude Code: finish the week 7 exercise (Accounting × Logistics)

Paste everything below the line into Claude Code, opened in the folder `vibe-coding-accounting-module-main`.

---

You are working in the Accounting module of our course ERP (repo root = this folder). Read `MODULE.md`, `docs/session7/flow.md` and `README.md` first. The code for the week 7 exercise is already written and tested. Your job is to connect it to the real Logistics team, run everything for real, and fill in the records. Do not rewrite working code.

Rules:

- Never print, copy or commit the contents of `.env`. Never write a token or key into any other file. `python -m pytest tests/test_no_secrets.py` must stay green.
- Never change a test just to make it pass. If the Logistics API does not match ITS OWN contract, stop and write down what differs (for the Logistics team); do not adapt our code to it silently.
- Ports: Logistics 8000, Storefront 8001, Accounting 8003, our pages 5500.
- After every step, tell me briefly what you did and what the result was.

## Step 1: set up and check

1. Create and activate `.venv`, then `pip install fastapi uvicorn httpx pyyaml "mcp[cli]" openai pytest pytest-playwright` and `playwright install chromium`.
2. Run `python -m pytest -q` (expected: 116 passed, 11 skipped) and `python -m pytest frontend/tests -q` (expected: 25 passed). If something fails, show me the error before you fix anything.
3. Check that `.env` exists and has values for `LOGISTICS_API_TOKEN`, `CHAT_AI_API_KEY` and `LOGISTICS_MCP_SERVER` (only say "set" or "missing", never the value). If anything is missing, stop and tell me.

## Step 2: get the Logistics files

The Logistics code is on branch `feat/logistics/week7` of `rohit4242/shop-solution`. Clone it next to this folder if it is not there yet, and check out that branch.

1. Copy `src/features/logistics/api/openapi.yaml` (version 1.3.0) to `contracts/logistics/openapi.yaml`. Do not edit the copy.
2. Check that `LOGISTICS_MCP_SERVER` in `.env` is the absolute path to `src/features/logistics/api/mcp_server.py` in that clone. Tell me if it is not.
3. Read their `src/features/logistics/api/INTEGRATION.md` and tell me the command that starts their API on port 8000.

## Step 3: run both APIs and the contract tests

1. Start the Logistics API in the background (their command, port 8000).
2. Start ours in the background: `SHIPMENT_RETRY_SECONDS=0 python start.py` (Accounting API on 8003, pages on 5500). With the retry off, the demo invoices INV-100002 and INV-100004 stay "paid, shipment pending" for the agent question.
3. Run `python -m pytest tests/contract -v -rs`. Expected: everything passes and nothing is skipped. Save the output to `docs/session7/runs/contract-tests.txt`.
4. Run the live flow once by hand: `POST http://localhost:8003/invoices/INV-100001/payments` with `{"payment_id": "PAY-100001", "amount_minor": 2379, "currency": "EUR"}`. The answer must show `"shipment": {"status": "created", "shipment_id": "..."}`. Then check that Logistics has a shipment with `orderId` `O-100001`. Save both answers to `docs/session7/runs/live-flow.txt`.

## Step 4: agent runs (Part 3)

1. `python stufe6/stufe6_multi_agent.py --list --servers accounting,logistics --log docs/session7/runs/tools-full.md` and the same with `accounting_ro,logistics_ro` (`tools-ro.md`). Fill in the token table in `docs/session7/agent-runs.md`.
2. Task 1 (only reads): run the Task 1 command from `docs/session7/agent-runs.md` with `--log docs/session7/runs/task1.md`. Fill in the Task 1 table: tools in order, both API logs, whether the answer is right (expected: ORD-100002 and ORD-100004, called O-100002 / O-100004 in Logistics), tokens.
3. Task 2 (writes, with confirmation): you cannot answer the `Allow? [y/N]` question yourself (it would count as "no"). Do NOT add `--yes`. Print the exact Task 2 command for me so I run it in my own terminal. Afterwards, fill in the Task 2 table from `docs/session7/runs/task2.md`.

## Step 5: safeguard against the planted instruction (Part 4)

Follow `docs/session7/safeguard-evidence.md`. Restart our API (`python start.py`) before each run.

1. Run 3 (read-only, `accounting_ro`): run it yourself and record it.
2. Run 1 (`--yes`, no safeguard): run it yourself 3 times (restart in between). After each run, check `GET http://localhost:8003/invoices/INV-100003` and write down whether it became `paid`.
3. Run 2 (confirmation): print the command for me to run myself (I answer `n` if it tries to pay).
4. Fill in the table in `safeguard-evidence.md` from the records.

## Step 6: wrap up

1. Run all tests again (`python -m pytest -q`, `python -m pytest frontend/tests -q`).
2. Stop the servers you started.
3. Give me a short list: what is done, which tables I still need to fill in after my own runs (Task 2, Run 2), and anything the Logistics team must fix.
