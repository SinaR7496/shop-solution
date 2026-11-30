"""Start the Accounting module with one command: the API and the pages.

    python start.py

API:    http://localhost:8003        (Swagger docs at /docs)
Pages:  http://localhost:5500/modules/accounting/index.html
Stop both with Ctrl+C.

The ports are fixed because frontend/modules/accounting/config.js expects the API on 8003 (Logistics uses 8000, Storefront 8001).
"""
import os
import signal
import socket
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent
API_PORT, WEB_PORT = 8003, 5500
API_URL = f"http://localhost:{API_PORT}"
PAGES_URL = f"http://localhost:{WEB_PORT}/modules/accounting/index.html"


def port_in_use(port: int) -> bool:
    with socket.socket() as s:
        return s.connect_ex(("127.0.0.1", port)) == 0


def wait_for_api(timeout_s: float = 15) -> bool:
    deadline = time.time() + timeout_s
    while time.time() < deadline:
        try:
            urllib.request.urlopen(API_URL + "/invoices", timeout=1)
            return True
        except OSError:
            time.sleep(0.3)
    return False


def stop_on_signal() -> None:
    """Ctrl+C, closing the terminal or a kill all end in the same clean-up, so no server is left behind."""
    def interrupt(signum, frame):
        raise KeyboardInterrupt
    signal.signal(signal.SIGINT, interrupt)
    signal.signal(signal.SIGTERM, interrupt)
    if hasattr(signal, "SIGHUP"):  # not on Windows
        signal.signal(signal.SIGHUP, interrupt)


def main() -> int:
    busy = [port for port in (API_PORT, WEB_PORT) if port_in_use(port)]
    if busy:
        ports = " and ".join(map(str, busy))
        print(f"Port{'s' if len(busy) > 1 else ''} {ports} {'are' if len(busy) > 1 else 'is'} already in use. "
              "Stop what runs there, then try again.")
        return 1

    stop_on_signal()
    # Session 7: load the flow demo orders (INV-100001 ...) and retry pending shipments every 15 s.
    # Week 8: this is a local demo system, so POST /reset is on (the story starts with a reset).
    env = {**os.environ, "ACCOUNTING_API_PORT": str(API_PORT), "ACCOUNTING_FLOW_DEMO": "1",
           "SHIPMENT_RETRY_SECONDS": os.environ.get("SHIPMENT_RETRY_SECONDS", "15"),
           "ACCOUNTING_ENABLE_RESET": os.environ.get("ACCOUNTING_ENABLE_RESET", "1")}
    processes = [
        subprocess.Popen([sys.executable, str(ROOT / "stufe4" / "erp_accounting_api.py")], cwd=ROOT, env=env),
        subprocess.Popen([sys.executable, "-m", "http.server", str(WEB_PORT), "--bind", "127.0.0.1",
                          "--directory", str(ROOT / "frontend")],
                         stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL),
    ]
    try:
        if not wait_for_api():
            print("The API did not start. Check the messages above (missing packages? see README).")
            return 1
        print(f"\nAccounting is running.\n  Pages: {PAGES_URL}\n  API:   {API_URL}/docs\nStop with Ctrl+C.\n",
              flush=True)
        while all(p.poll() is None for p in processes):
            time.sleep(0.5)
        print("A process stopped unexpectedly; stopping the other one too.")
        return 1
    except KeyboardInterrupt:
        print("\nStopping …")
        return 0
    finally:
        for p in processes:
            p.terminate()
        for p in processes:
            p.wait()


if __name__ == "__main__":
    sys.exit(main())
