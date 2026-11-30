# How to start the Accounting API and MCP server

These files are also in our repository, in the folder `stufe4/`.

```
pip install openai "mcp[cli]" fastapi uvicorn pyyaml httpx pytest

# Terminal 1: start the API (Swagger docs at http://localhost:8003/docs)
# CORS is on for every origin, so a browser UI on another port can call it.
# To allow only some origins: ACCOUNTING_CORS_ORIGINS=http://localhost:5500,http://localhost:3000
python stufe4/erp_accounting_api.py

# Terminal 2: run the stage 4 agent. It starts the MCP server itself over stdio.
export CHAT_AI_API_KEY=<your Academic Cloud key>
python stufe4/stufe4_mcp_agent.py "Which invoices are still open?"

# Without a key, run a scripted demo of all the MCP tools:
python stufe4/stufe4_mcp_agent.py --no-llm

# Optional: open the MCP Inspector (needs Node.js)
mcp dev stufe4/erp_accounting_mcp_server.py

# Session 7: read-only server (no writing tools) and the stage 6 agent with several servers
python stufe4/erp_accounting_mcp_server.py --read-only
python stufe6/stufe6_multi_agent.py --list

# Run the tests
python -m pytest -q
```

Default model: `qwen3-30b-a3b-instruct-2507`. You can change it with `CHAT_AI_MODEL`.
