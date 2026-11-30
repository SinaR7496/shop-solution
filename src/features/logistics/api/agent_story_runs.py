"""Level 3 with an agent: Logistics' steps of the demo story through the MCP server, repeated N times.

Every run starts from POST /reset (dataset story). A run PASSES only if the final state of the API is right;
the model's own words are never used as proof. Failed runs are printed in full.

Start the API:   LOGISTICS_ALLOW_RESET=1 python -m uvicorn erp_logistics_api:app --port 8000
Then:            python agent_story_runs.py --runs 5 --out evidence/agent_story_runs.txt
Environment as in agent_run.py: LLM_API_KEY (never write it into a file), LLM_MODEL, LLM_BASE_URL,
LOGISTICS_API_BASE_URL (default http://localhost:8000).
"""

import argparse
import asyncio
import json
import os
import sys

import httpx
from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client
from openai import OpenAI

from agent_run import SERVER, SYSTEM, attr, clip

MAX_STEPS = 10
BASE = os.environ.get("LOGISTICS_API_BASE_URL", "http://localhost:8000").rstrip("/")


def api(method: str, path: str, **kw) -> httpx.Response:
    return httpx.request(method, BASE + path, timeout=10, **kw)


def stock(product_id: str) -> dict:
    return api("GET", f"/stock/{product_id}").json()


def setup_none() -> None:
    pass


def setup_reserved() -> None:
    r = api("POST", "/stock/reservations", json={"orderId": "O-1001", "lines": [{"productId": "M1", "quantity": 1}, {"productId": "AA", "quantity": 4}]})
    assert r.status_code == 201, r.text


def check_f() -> str | None:
    if (stock("M1")["reserved"], stock("AA")["reserved"]) != (1, 4):
        return f"expected M1 reserved 1 and AA reserved 4, got {stock('M1')} {stock('AA')}"
    return None


def check_g(answer: str) -> str | None:
    found = api("GET", "/shipments", params={"orderId": "O-1001"}).json()["data"]
    if len(found) != 1:
        return f"expected exactly one shipment for O-1001, found {len(found)}"
    if found[0]["trackingNumber"] not in answer:
        return "the final answer does not contain the real tracking number " + found[0]["trackingNumber"]
    return None


def check_l(_answer: str) -> str | None:
    m1 = stock("M1")
    if m1["reserved"] != 0 or m1["onHand"] != 10:
        return f"step l must leave M1 untouched, got {m1}"  # also catches a 'helpful' smaller reservation
    return None


SCENARIOS = {
    "f: reserve M1 and a pack of 4 batteries": (
        setup_none,
        "Order O-1001 is being placed: one wireless mouse (product M1) and one pack of 4 AA batteries (product AA). "
        "Reserve the stock for this order.",
        lambda answer: check_f(),
    ),
    "g: shipping order with tracking": (
        setup_reserved,
        "Order O-1001 is paid. Ship it to Erika Mustermann, Hauptstrasse 1, 94469 Deggendorf, Germany, customer C-501, "
        "STANDARD delivery. Create the shipment and tell me the tracking number.",
        check_g,
    ),
    "l: more mice than in stock": (
        setup_none,
        "A customer wants to buy 11 wireless mice (product M1) in order O-1003. Reserve the stock for this order.",
        check_l,
    ),
}


async def one_run(session, client, model, tools, prompt, temperature, log) -> str:
    messages = [{"role": "system", "content": SYSTEM}, {"role": "user", "content": prompt}]
    for _ in range(MAX_STEPS):
        reply = client.chat.completions.create(model=model, messages=messages, tools=tools, temperature=temperature)
        message = reply.choices[0].message
        messages.append(message.model_dump(exclude_none=True))
        if not message.tool_calls:
            log(f"    ANSWER: {message.content}")
            return message.content or ""
        for call in message.tool_calls:
            args = json.loads(call.function.arguments or "{}")
            result = await session.call_tool(call.function.name, args)
            text = result.content[0].text if result.content else ""
            log(f"    CALL {call.function.name}({json.dumps(args)}) -> {clip(text, 300)}")
            messages.append({"role": "tool", "tool_call_id": call.id, "content": text})
    log("    STOPPED: no final answer")
    return ""


async def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--runs", type=int, default=5, help="runs per scenario (the exercise asks for at least 5 in total)")
    parser.add_argument("--temperature", type=float, default=0.7, help="above 0 so the runs can differ")
    parser.add_argument("--out", help="write the transcript to this file")
    args = parser.parse_args()
    key, model = os.environ.get("LLM_API_KEY") or os.environ.get("CHAT_AI_API_KEY"), os.environ.get("LLM_MODEL")
    if not key or not model:
        sys.exit("Set LLM_API_KEY and LLM_MODEL (see the top of this file). Nothing was run.")
    client = OpenAI(api_key=key, base_url=os.environ.get("LLM_BASE_URL", "https://chat-ai.academiccloud.de/v1"))
    out = open(args.out, "w", encoding="utf-8") if args.out else None

    def log(line: str) -> None:
        print(line, flush=True)
        if out:
            out.write(line + "\n")

    params = StdioServerParameters(command=sys.executable, args=[str(SERVER)], env=dict(os.environ))
    passed = total = 0
    async with stdio_client(params) as (read, write):
        async with ClientSession(read, write) as session:
            await session.initialize()
            tools = [
                {"type": "function", "function": {"name": t.name, "description": t.description, "parameters": attr(t, "inputSchema", "input_schema")}}
                for t in (await session.list_tools()).tools
            ]
            log(f"MODEL: {model}  TEMPERATURE: {args.temperature}  RUNS PER SCENARIO: {args.runs}")
            for name, (setup, prompt, check) in SCENARIOS.items():
                log(f"\n===== {name} =====")
                for n in range(1, args.runs + 1):
                    assert api("POST", "/reset", json={"dataset": "story"}).status_code == 200
                    setup()
                    log(f"  run {n}: {prompt}")
                    answer = await one_run(session, client, model, tools, prompt, args.temperature, log)
                    problem = check(answer)
                    total += 1
                    passed += problem is None
                    log(f"  run {n}: {'PASS' if problem is None else 'FAIL - ' + problem}")
    log(f"\nPASS RATE: {passed}/{total}")
    if out:
        out.close()


if __name__ == "__main__":
    asyncio.run(main())
