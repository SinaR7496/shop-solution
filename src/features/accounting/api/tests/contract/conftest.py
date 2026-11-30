"""Shared set-up for the contract tests against the Logistics team's REAL running API.

Their contract: contracts/logistics/openapi.yaml (copy of their openapi.yaml, with their
version number; override the path with LOGISTICS_OPENAPI). Their API: LOGISTICS_API_URL
(default http://localhost:8000). Our token: LOGISTICS_API_TOKEN, from the environment or
from .env (never committed).

Tests that need their spec are skipped while the file is missing; tests that need their
API are skipped while it is not reachable. So `python -m pytest` stays green on a laptop
without their API, and `python -m pytest tests/contract -rs` shows what was skipped.
"""
import os
import socket
import sys
import urllib.parse
from pathlib import Path

import pytest
import yaml

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO / "stufe4"))
from logistics_client import LogisticsClient, load_dotenv  # noqa: E402

load_dotenv()
SPEC_PATH = Path(os.environ.get("LOGISTICS_OPENAPI", REPO / "contracts" / "logistics" / "openapi.yaml"))
LOGISTICS_URL = os.environ.get("LOGISTICS_API_URL", "http://localhost:8000").rstrip("/")
ACCOUNTING_URL = os.environ.get("ACCOUNTING_API_URL", "http://localhost:8003").rstrip("/")


def reachable(url: str) -> bool:
    parts = urllib.parse.urlparse(url)
    try:
        with socket.create_connection((parts.hostname, parts.port or 80), timeout=1):
            return True
    except OSError:
        return False


@pytest.fixture(scope="session")
def logistics_spec() -> dict:
    if not SPEC_PATH.is_file():
        pytest.skip(f"Logistics contract not found at {SPEC_PATH}; copy their openapi.yaml there")
    return yaml.safe_load(SPEC_PATH.read_text(encoding="utf-8"))


@pytest.fixture(scope="session")
def create_shipment_op(logistics_spec) -> dict:
    op = logistics_spec.get("paths", {}).get("/shipments", {}).get("post")
    assert op, "the Logistics contract has no POST /shipments, but the flow depends on it"
    return op


@pytest.fixture(scope="session")
def logistics_api() -> LogisticsClient:
    if not reachable(LOGISTICS_URL):
        pytest.skip(f"Logistics API not running at {LOGISTICS_URL}")
    if not os.environ.get("LOGISTICS_API_TOKEN"):
        pytest.skip("LOGISTICS_API_TOKEN not set (put it in .env)")
    return LogisticsClient(base_url=LOGISTICS_URL, timeout_s=5)


@pytest.fixture(scope="session")
def accounting_url() -> str:
    if not reachable(ACCOUNTING_URL):
        pytest.skip(f"Accounting API not running at {ACCOUNTING_URL} (python start.py)")
    return ACCOUNTING_URL
