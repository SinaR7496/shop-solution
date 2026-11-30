"""Browser tests for the Accounting pages (Playwright), written from the acceptance criteria
in specs/ui/ui-spec.md §8. Each test names its criterion (AC-n).

Run from the repository root (needs pytest-playwright and `playwright install chromium`):
    python -m pytest frontend/tests

The fixtures start everything the tests need, in this process:
- the real Accounting API (stufe4/erp_accounting_api.py) on port 8003, reset to its demo data
  before every test, and
- a static web server for frontend/ on port 5500.
Stop your own API or web server on these ports first.

Tests find elements the way a user does (label, role, visible text), never by internal ids.
"""
import functools
import importlib.util
import socket
import sys
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import pytest
import uvicorn
from playwright.sync_api import expect

REPO = Path(__file__).resolve().parents[2]
FRONTEND = REPO / "frontend"
SCREENSHOTS = Path(__file__).resolve().parent / "screenshots"
API_URL = "http://localhost:8003"
PAGE_URL = "http://localhost:5500/modules/accounting/index.html"

_spec = importlib.util.spec_from_file_location("erp_accounting_api", REPO / "stufe4" / "erp_accounting_api.py")
api = importlib.util.module_from_spec(_spec)
sys.modules["erp_accounting_api"] = api
_spec.loader.exec_module(api)


def _require_free(port: int) -> None:
    with socket.socket() as s:
        if s.connect_ex(("127.0.0.1", port)) == 0:
            pytest.exit(f"Port {port} is in use. Stop your own API or web server, then run the tests again.")


class _QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


@pytest.fixture(scope="session", autouse=True)
def servers():
    _require_free(8003)
    _require_free(5500)
    api_server = uvicorn.Server(uvicorn.Config(api.app, host="127.0.0.1", port=8003, log_level="warning"))
    threading.Thread(target=api_server.run, daemon=True).start()
    web = ThreadingHTTPServer(("127.0.0.1", 5500), functools.partial(_QuietHandler, directory=str(FRONTEND)))
    threading.Thread(target=web.serve_forever, daemon=True).start()
    while not api_server.started:
        pass
    yield
    api_server.should_exit = True
    web.shutdown()


@pytest.fixture(autouse=True)
def demo_data():
    """Every test starts from the demo data of spec §8 (INV-1001 paid, INV-1002 and INV-1003 open)."""
    api.reset_store(seed=True)


@pytest.fixture
def browser_context_args(browser_context_args):
    return {**browser_context_args, "viewport": {"width": 1200, "height": 900}}


@pytest.fixture
def api_requests(page):
    """Requests the page sends to the API (CORS preflights left out), as 'METHOD path'."""
    sent = []
    page.on("request", lambda r: sent.append(f"{r.method} {r.url[len(API_URL):]}")
            if r.url.startswith(API_URL) and r.method != "OPTIONS" else None)
    return sent


@pytest.fixture
def screenshot(page):
    def take(name: str) -> None:
        SCREENSHOTS.mkdir(exist_ok=True)
        page.screenshot(path=str(SCREENSHOTS / f"{name}.png"), full_page=True)
    return take


def shown(page, text: str, exact: bool = False):
    """Text the user sees in the page content. The screen-reader live region repeats messages
    outside the main content, so it is not searched here."""
    return page.get_by_role("main").get_by_text(text, exact=exact)


def open_list(page):
    page.goto(PAGE_URL + "#/accounting")


def open_invoice(page, invoice_id: str):
    page.goto(f"{PAGE_URL}#/accounting/invoices/{invoice_id}")
    expect(page.get_by_role("heading", name=f"Invoice {invoice_id}")).to_be_visible()


FOCUSED_NAME = ("(() => { const e = document.activeElement;"
                " return ((e.labels && e.labels[0]) ? e.labels[0].textContent : e.textContent).trim(); })()")


def tab_until(page, name: str, limit: int = 40) -> list:
    """Press Tab until the focused element is labelled or named `name`; return the names passed."""
    seen = []
    for _ in range(limit):
        page.keyboard.press("Tab")
        seen.append(page.evaluate(FOCUSED_NAME))
        if seen[-1] == name:
            return seen
    raise AssertionError(f"Tab never reached {name!r}; focus went through {seen}")
