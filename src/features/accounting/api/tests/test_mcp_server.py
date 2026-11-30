"""Safeguard (docs/session7/threat-list.md): the read-only MCP configuration has no writing
tools, and every tool says whether it writes (readOnlyHint), so the stage 6 agent can ask
before each writing call. Starts the real MCP server over stdio, like the agent does."""
import asyncio
import os
import sys
from pathlib import Path

import pytest

mcp = pytest.importorskip("mcp")
from mcp import ClientSession, StdioServerParameters  # noqa: E402
from mcp.client.stdio import stdio_client  # noqa: E402

SERVER = Path(__file__).resolve().parent.parent / "stufe4" / "erp_accounting_mcp_server.py"
WRITING = {"create_invoice", "record_payment", "create_credit_note", "request_shipment"}
READING = {"list_invoices", "get_invoice"}


def list_tools(*args):
    async def run():
        params = StdioServerParameters(command=sys.executable, args=[str(SERVER), *args], env=dict(os.environ))
        async with stdio_client(params) as (read, write):
            async with ClientSession(read, write) as session:
                await session.initialize()
                return (await session.list_tools()).tools
    return asyncio.run(run())


def read_only_hint(tool):
    a = tool.annotations
    if a is None:
        return None
    return getattr(a, "read_only_hint", None) if hasattr(a, "read_only_hint") else getattr(a, "readOnlyHint", None)


def test_full_server_marks_every_tool():
    tools = {t.name: t for t in list_tools()}
    assert set(tools) == READING | WRITING
    for name in READING:
        assert read_only_hint(tools[name]) is True, name
    for name in WRITING:
        assert read_only_hint(tools[name]) is False, name


def test_read_only_server_has_no_writing_tools():
    assert {t.name for t in list_tools("--read-only")} == READING
