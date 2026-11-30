"""Stage 4 agent: the MCP host. It has no tools of its own.

It starts the MCP server below as a child process (stdio), asks it for its tools
(tools/list), passes name, description and schema unchanged to the model and executes
every tool call the model makes via tools/call. Same loop and step limit as stage 3.

    python stufe4/stufe4_mcp_agent.py "Which invoices are still open?"
    python stufe4/stufe4_mcp_agent.py --no-llm        # scripted demo, no API key needed

LLM configuration (OpenAI-compatible, nothing is hard-coded):
    CHAT_AI_API_KEY   Academic Cloud Chat AI key (preferred, as in the exercise sheet)
    CHAT_AI_BASE_URL  default https://chat-ai.academiccloud.de/v1
    CHAT_AI_MODEL     default qwen3-30b-a3b-instruct-2507 (see TASK05_NOTES.md: the Llama-3.1-8B
                      endpoint rejects a second tool-call turn)
  or
    OPENAI_API_KEY, OPENAI_BASE_URL (optional), OPENAI_MODEL (default gpt-4o-mini)
"""
from __future__ import annotations

import argparse
import asyncio
import json
import os
import sys
from pathlib import Path

from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client

SERVER = "erp_accounting_mcp_server.py"
MAX_STEPS = 10
DEFAULT_CHAT_AI_MODEL = "qwen3-30b-a3b-instruct-2507"
HERE = Path(__file__).resolve().parent

SYSTEM_PROMPT = (
    "You operate the Accounting module of an ERP system only through the given tools. "
    "Amounts are integer cents in fields ending in _minor (e.g. 53431 = 534.31 EUR). "
    "Never invent IDs, amounts or results: if a tool returns an ERROR, report it to the user. "
    "Answer briefly in the language of the user."
)


def server_params() -> StdioServerParameters:
    # Pass the full environment so e.g. ACCOUNTING_API_URL reaches the server.
    return StdioServerParameters(command=sys.executable, args=[str(HERE / SERVER)], env=dict(os.environ))


def tool_text(result) -> str:
    text = "\n".join(getattr(block, "text", str(block)) for block in result.content)
    is_error = getattr(result, "is_error", None) or getattr(result, "isError", False)
    return ("ERROR: " + text) if is_error and not text.startswith("ERROR") else text


def to_openai_tool(tool) -> dict:
    return {"type": "function", "function": {
        "name": tool.name, "description": tool.description or "",
        # MCP SDK v2 names the field input_schema, v1 inputSchema
        "parameters": (getattr(tool, "input_schema", None) or getattr(tool, "inputSchema", None)
                       or {"type": "object", "properties": {}})}}


def llm_config() -> tuple:
    if os.environ.get("CHAT_AI_API_KEY"):
        return (os.environ["CHAT_AI_API_KEY"],
                os.environ.get("CHAT_AI_BASE_URL", "https://chat-ai.academiccloud.de/v1"),
                os.environ.get("CHAT_AI_MODEL", DEFAULT_CHAT_AI_MODEL))
    if os.environ.get("OPENAI_API_KEY"):
        return (os.environ["OPENAI_API_KEY"], os.environ.get("OPENAI_BASE_URL") or None,
                os.environ.get("OPENAI_MODEL", "gpt-4o-mini"))
    sys.exit(
        "No LLM API key found. Set CHAT_AI_API_KEY (Academic Cloud Chat AI) or OPENAI_API_KEY,\n"
        "e.g.  export CHAT_AI_API_KEY=...   then run the agent again.\n"
        "Without a key you can still run the scripted demo:  python stufe4/stufe4_mcp_agent.py --no-llm"
    )


def short(text: str, limit: int = 300) -> str:
    return text if len(text) <= limit else text[:limit] + " ..."


async def run_agent(prompt: str, max_steps: int) -> str:
    from openai import OpenAI

    api_key, base_url, model = llm_config()
    client = OpenAI(api_key=api_key, base_url=base_url)
    async with stdio_client(server_params()) as (read, write):
        async with ClientSession(read, write) as session:
            await session.initialize()
            mcp_tools = (await session.list_tools()).tools                 # 1. tools/list
            tools = [to_openai_tool(t) for t in mcp_tools]                  # 2. pass to the model
            print(f"Model: {model} | tools from {SERVER}: {', '.join(t.name for t in mcp_tools)}\n")
            messages = [{"role": "system", "content": SYSTEM_PROMPT}, {"role": "user", "content": prompt}]
            step = 0
            for _ in range(max_steps):
                try:
                    reply = client.chat.completions.create(model=model, messages=messages, tools=tools)
                except Exception as exc:  # e.g. provider-side limits; report instead of a traceback
                    return f"LLM ERROR ({exc.__class__.__name__}): {exc}"
                message = reply.choices[0].message
                if not message.tool_calls:
                    return message.content or ""
                messages.append({"role": "assistant", "content": message.content or "",
                                 "tool_calls": [c.model_dump() for c in message.tool_calls]})
                for call in message.tool_calls:
                    step += 1
                    try:
                        args = json.loads(call.function.arguments or "{}")
                    except json.JSONDecodeError:
                        args = {}
                    print(f"[{step}] {call.function.name}({json.dumps(args, ensure_ascii=False)})")
                    result = await session.call_tool(call.function.name, args)  # 3. tools/call
                    text = tool_text(result)
                    print(f"    -> {short(text)}")
                    messages.append({"role": "tool", "tool_call_id": call.id, "content": text})
            return f"Stopped after {max_steps} model turns without a final answer."


# Scripted demo: the same MCP path (agent -> stdio -> MCP server -> HTTP -> API) but the
# calls are fixed in code instead of chosen by a model. NOT evidence of an LLM run.
SCRIPTED = [
    ("Happy path: which invoices are open? Invoice order ORD-2001.", [
        ("list_invoices", {"payment_status": "open"}),
        ("create_invoice", {"order_id": "ORD-2001", "items": [
            {"product_id": "P-100", "quantity": 3, "unit_price_net_minor": 1999, "vat_category": "standard"},
            {"product_id": "P-200", "quantity": 1, "unit_price_net_minor": 1250, "vat_category": "reduced"}]}),
    ]),
    ("Error case: status of invoice INV-2000 (does not exist), and an order ID used as invoice ID.", [
        ("get_invoice", {"invoice_id": "INV-2000"}),
        ("get_invoice", {"invoice_id": "ORD-1002"}),
    ]),
    ("Several steps: pay invoice INV-1002 in full, then credit one returned P-100 of INV-1001.", [
        ("get_invoice", {"invoice_id": "INV-1002"}),
        ("record_payment", {"invoice_id": "INV-1002", "payment_id": "PAY-5001", "amount_minor": "<gross>"}),
        ("create_credit_note", {"invoice_id": "INV-1001", "return_id": "RET-9001", "order_id": "ORD-1001",
                                "items": [{"product_id": "P-100", "quantity_returned": 1}]}),
        ("create_credit_note", {"invoice_id": "INV-1001", "return_id": "RET-9002", "order_id": "ORD-1001",
                                "items": [{"product_id": "P-100", "quantity_returned": 2}]}),
    ]),
]


async def run_scripted() -> None:
    async with stdio_client(server_params()) as (read, write):
        async with ClientSession(read, write) as session:
            await session.initialize()
            tools = (await session.list_tools()).tools
            print(f"tools/list from {SERVER}: {', '.join(t.name for t in tools)}")
            resources = (await session.list_resources()).resources
            print(f"resources: {', '.join(str(r.uri) for r in resources)}")
            step, last = 0, ""
            for title, calls in SCRIPTED:
                print(f"\n=== {title}")
                for name, args in calls:
                    if args.get("amount_minor") == "<gross>":  # result of the previous call feeds this one
                        args = {**args, "amount_minor": json.loads(last)["gross_total_minor"]}
                    step += 1
                    print(f"[{step}] {name}({json.dumps(args, ensure_ascii=False)})")
                    last = tool_text(await session.call_tool(name, args))
                    print(f"    -> {short(last)}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Stage 4 MCP agent for the ERP Accounting module")
    parser.add_argument("prompt", nargs="?", help="task for the agent")
    parser.add_argument("--no-llm", action="store_true", help="run the scripted MCP demo without a model")
    parser.add_argument("--max-steps", type=int, default=MAX_STEPS)
    args = parser.parse_args()
    if args.no_llm:
        asyncio.run(run_scripted())
        return
    if not args.prompt:
        parser.error("a prompt is required (or use --no-llm)")
    llm_config()  # fail fast with a clear message if no key is set
    print("\n" + asyncio.run(run_agent(args.prompt, args.max_steps)))


if __name__ == "__main__":
    main()
