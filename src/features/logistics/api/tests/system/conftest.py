"""System tests of the demo story, Logistics' steps (exercise "The Finished, Tested ERP", levels 2 and 3).

They talk HTTP to the RUNNING Logistics service and reset it first, so they never run by accident:

    LOGISTICS_ALLOW_RESET=1 python -m uvicorn erp_logistics_api:app --port 8000     # in src/features/logistics/api
    ERP_SYSTEM_TESTS=1 python -m pytest tests/system -v -rs                        # PowerShell: $env:ERP_SYSTEM_TESTS=1

Settings: LOGISTICS_API_URL (default http://localhost:8000). If the service runs behind the demo adapter
(demo_api.py), LOGISTICS_API_TOKEN is sent as Bearer token. Every step test has its own setup (reset plus exactly
the data it needs), so it runs on its own.
"""

import os

import httpx
import pytest

LOGISTICS_URL = os.environ.get("LOGISTICS_API_URL", "http://localhost:8000").rstrip("/")


class Logistics:
    def __init__(self, base_url: str, token: str = "") -> None:
        headers = {"Authorization": f"Bearer {token}"} if token else {}
        self.http = httpx.Client(base_url=base_url, headers=headers, timeout=10)

    def reset(self, dataset: str = "empty") -> None:
        r = self.http.post("/reset", json={"dataset": dataset})
        assert r.status_code == 200, f"Logistics reset failed: {r.status_code} {r.text}"

    def get(self, path: str, **params) -> httpx.Response:
        return self.http.get(path, params=params or None)

    def post(self, path: str, body=None) -> httpx.Response:
        return self.http.post(path, json=body)

    def put(self, path: str, body=None) -> httpx.Response:
        return self.http.put(path, json=body)

    def stock(self, product_id: str) -> dict:
        r = self.get(f"/stock/{product_id}")
        assert r.status_code == 200, r.text
        return r.json()


@pytest.fixture(scope="session")
def logistics() -> Logistics:
    if os.environ.get("ERP_SYSTEM_TESTS") != "1":
        pytest.skip("system tests reset the running service; set ERP_SYSTEM_TESTS=1 to run them")
    try:
        r = httpx.get(f"{LOGISTICS_URL}/shipping/methods", timeout=3)
    except httpx.HTTPError:
        pytest.skip(f"Logistics API not running at {LOGISTICS_URL}")
    if r.status_code not in (200, 401):
        pytest.skip(f"{LOGISTICS_URL} answered {r.status_code}; is this the Logistics API?")
    return Logistics(LOGISTICS_URL, os.environ.get("LOGISTICS_API_TOKEN", "").strip())
