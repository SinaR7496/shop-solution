"""HTTP client for the Logistics API: the one call Accounting makes, POST /shipments.

Configuration comes from environment variables (or a local .env file, which is in
.gitignore and never committed):

    LOGISTICS_API_URL     default http://localhost:8000 (the Logistics team's port)
    LOGISTICS_API_TOKEN   the token Logistics gave us; it may only create shipments
    LOGISTICS_TIMEOUT_S   default 3 seconds, so a hanging Logistics API does not block
                          the payment booking for long

The token is sent as "Authorization: Bearer <token>" and is never printed or logged.
Only the standard library is used (urllib), so this file needs no extra package.
"""
from __future__ import annotations

import json
import os
import socket
import urllib.error
import urllib.request
from pathlib import Path
from typing import Optional, Tuple

REPO = Path(__file__).resolve().parent.parent


def load_dotenv(path: Path = REPO / ".env") -> None:
    """Read KEY=VALUE lines from .env into os.environ, without overriding values that are
    already set. Minimal on purpose (no extra dependency)."""
    if not path.is_file():
        return
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


class LogisticsClient:
    def __init__(self, base_url: Optional[str] = None, token: Optional[str] = None,
                 timeout_s: Optional[float] = None) -> None:
        load_dotenv()
        self.base_url = (base_url or os.environ.get("LOGISTICS_API_URL", "http://localhost:8000")).rstrip("/")
        self.token = token if token is not None else os.environ.get("LOGISTICS_API_TOKEN", "")
        self.timeout_s = timeout_s or float(os.environ.get("LOGISTICS_TIMEOUT_S", "3"))

    def __repr__(self) -> str:  # never show the token, e.g. in a traceback or a log
        return f"LogisticsClient(base_url={self.base_url!r}, token={'set' if self.token else 'missing'})"

    def create_shipment(self, body: dict) -> Tuple[int, object]:
        """POST /shipments. Returns (status_code, parsed JSON or text).
        status_code 0 = Logistics not reachable (refused, DNS, timeout)."""
        headers = {"Content-Type": "application/json", "Accept": "application/json"}
        if self.token:
            headers["Authorization"] = f"Bearer {self.token}"
        request = urllib.request.Request(self.base_url + "/shipments", method="POST", headers=headers,
                                         data=json.dumps(body).encode("utf-8"))
        try:
            with urllib.request.urlopen(request, timeout=self.timeout_s) as response:
                return response.status, _parse(response.read())
        except urllib.error.HTTPError as exc:  # 4xx / 5xx still carry a body
            return exc.code, _parse(exc.read())
        except (urllib.error.URLError, socket.timeout, ConnectionError, OSError):
            return 0, None


def _parse(raw: bytes) -> object:
    try:
        return json.loads(raw.decode("utf-8") or "null")
    except ValueError:
        return raw.decode("utf-8", errors="replace")
