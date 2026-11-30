"""System tests of the demo story (exercise "The Finished, Tested ERP", levels 2 and 3), Accounting's
steps. They talk HTTP to the RUNNING modules and reset them first, so they never run by accident:

    python start.py                                   # Accounting on 8003 (reset is on)
    ERP_SYSTEM_TESTS=1 python -m pytest tests/system -v -rs      # PowerShell: $env:ERP_SYSTEM_TESTS=1

Settings: ACCOUNTING_API_URL (default http://localhost:8003). On the shared system with the
login check on, ACCOUNTING_SESSION_TOKEN (the Accounting staff session) is sent as Bearer.

Every step test has its own setup (reset + exactly the data it needs), so it runs on its own.
Until Storefront's checkout API exists, the setup sends the orders the way Storefront will
(POST /invoices + POST .../payments, story data in tests/story_data.py). When it exists, the
`storefront_*` helpers in test_story_accounting.py are the only place to change.
"""
import os
import sys
from pathlib import Path

import httpx
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "stufe4"))
from logistics_client import load_dotenv  # noqa: E402

load_dotenv()
ACCOUNTING_URL = os.environ.get("ACCOUNTING_API_URL", "http://localhost:8003").rstrip("/")


class Accounting:
    def __init__(self, base_url: str, session_token: str = "") -> None:
        headers = {"Authorization": f"Bearer {session_token}"} if session_token else {}
        self.http = httpx.Client(base_url=base_url, headers=headers, timeout=10)

    def reset(self, dataset: str = "empty") -> None:
        r = self.http.post("/reset", json={"dataset": dataset})
        assert r.status_code == 200, f"Accounting reset failed: {r.status_code} {r.text}"

    def get(self, path: str, **params) -> httpx.Response:
        return self.http.get(path, params=params or None)

    def post(self, path: str, body=None) -> httpx.Response:
        return self.http.post(path, json=body)


@pytest.fixture(scope="session")
def accounting() -> Accounting:
    if os.environ.get("ERP_SYSTEM_TESTS") != "1":
        pytest.skip("system tests reset the running modules; set ERP_SYSTEM_TESTS=1 to run them")
    try:
        health = httpx.get(f"{ACCOUNTING_URL}/health", timeout=3)
    except httpx.HTTPError:
        pytest.skip(f"Accounting API not running at {ACCOUNTING_URL} (python start.py)")
    if health.status_code != 200:
        pytest.skip(f"{ACCOUNTING_URL}/health answered {health.status_code}; is this Accounting 0.5.0?")
    return Accounting(ACCOUNTING_URL, os.environ.get("ACCOUNTING_SESSION_TOKEN", "").strip())
