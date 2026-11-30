"""Scenario runner (lecture 8): scenarios.yaml -> reset APIs -> agent (stage 6, --yes) -> check via API,
repeated N times -> pass rate, steps and tokens per scenario.

    python start.py                       # with SHIPMENT_RETRY_SECONDS=0 for the shipment scenario
    (Logistics API on 8000, see docs/session7/agent-runs.md)
    python stufe6/scenario_runner.py --runs 5
    python stufe6/scenario_runner.py --only accounting-story-step-o-totals --runs 1

Writes one agent record per run (docs/session8/runs/<id>-<n>.md) and the report
docs/session8/scenario-report.md. The check never asks the agent whether it succeeded:
it queries the APIs (scenarios/checks.py). Only test data; never point it at a real system.
"""
from __future__ import annotations

import argparse
import os
import re
import subprocess
import sys
import time
from datetime import date
from pathlib import Path

import httpx
import yaml

HERE = Path(__file__).resolve().parent
REPO = HERE.parent
sys.path[:0] = [str(REPO), str(REPO / "stufe4")]
from logistics_client import load_dotenv  # noqa: E402
from scenarios import checks  # noqa: E402

RESET_URLS = {"accounting": os.environ.get("ACCOUNTING_API_URL", "http://localhost:8003").rstrip("/")}
TOKENS = re.compile(r"tokens used: (\d+) in, (\d+) out")


def accounting_http() -> httpx.Client:
    token = os.environ.get("ACCOUNTING_SESSION_TOKEN", "").strip()
    headers = {"Authorization": f"Bearer {token}"} if token else {}
    return httpx.Client(base_url=RESET_URLS["accounting"], headers=headers, timeout=10)


def reset(scenario: dict) -> None:
    for module, dataset in (scenario.get("reset") or {}).items():
        r = httpx.post(f"{RESET_URLS[module]}/reset", json={"dataset": dataset}, timeout=10)
        r.raise_for_status()


def run_agent(scenario: dict, log: Path) -> tuple:
    command = [sys.executable, str(HERE / "stufe6_multi_agent.py"), "--servers", ",".join(scenario["servers"]),
               "--yes", "--log", str(log), " ".join(scenario["task"].split())]
    env = {**os.environ, "PYTHONUTF8": "1", "PYTHONIOENCODING": "utf-8"}
    started = time.time()
    done = subprocess.run(command, cwd=REPO, env=env, capture_output=True, text=True, encoding="utf-8",
                          errors="replace", timeout=600)
    output = done.stdout + done.stderr
    answer = output.split("🤖", 1)[1].split("Record written", 1)[0].strip() if "🤖" in output else ""
    steps = re.findall(r"🔧 \[\d+\] ([\w]+)\(", output)
    tokens = TOKENS.findall(output)
    tokens_in = sum(int(a) for a, _ in tokens)
    tokens_out = sum(int(b) for _, b in tokens)
    return answer, steps, tokens_in, tokens_out, round(time.time() - started), done.returncode, output


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--file", default=str(REPO / "scenarios" / "scenarios.yaml"))
    parser.add_argument("--runs", type=int, help="runs per scenario (default: the scenario's `runs`)")
    parser.add_argument("--only", help="run only this scenario id")
    parser.add_argument("--out", default=str(REPO / "docs" / "session8"))
    args = parser.parse_args()
    load_dotenv()

    scenarios = yaml.safe_load(Path(args.file).read_text(encoding="utf-8"))
    if args.only:
        scenarios = [s for s in scenarios if s["id"] == args.only]
    out = Path(args.out)
    (out / "runs").mkdir(parents=True, exist_ok=True)
    report = [f"# Agent scenario report (Accounting), {date.today().isoformat()}", "",
              "Runner: `python stufe6/scenario_runner.py`. Agent: stage 6 with `--yes`, model from `.env`. "
              "Pass or fail is decided by the check against the Accounting API (`scenarios/checks.py`), "
              "never by the agent's own answer.", ""]
    summary = ["| Scenario | Servers | Passed | Pass rate | Avg tokens in / out |", "|---|---|---|---|---|"]
    details = []
    for scenario in scenarios:
        runs = args.runs or scenario.get("runs", 5)
        check = getattr(checks, scenario["check_code"])
        rows, passed, t_in, t_out = [], 0, 0, 0
        print(f"\n=== {scenario['id']} ({runs} runs)", flush=True)
        for n in range(1, runs + 1):
            reset(scenario)
            with accounting_http() as http:
                if scenario.get("setup_code"):
                    getattr(checks, scenario["setup_code"])(http)
                if scenario["id"] == "accounting-paid-orders-get-shipments":
                    ok, why = checks.precondition_paid_without_shipment(http)
                    if not ok:
                        print(f"  precondition failed: {why}. Start Accounting with SHIPMENT_RETRY_SECONDS=0.")
                        return 2
            log = out / "runs" / f"{scenario['id']}-{n}.md"
            answer, steps, tin, tout, seconds, code, output = run_agent(scenario, log)
            with accounting_http() as http:
                ok, why = check(http, answer)
            if code != 0:
                ok, why = False, f"agent exited with {code}: {output.strip().splitlines()[-1] if output.strip() else ''}"
            passed += ok
            t_in += tin
            t_out += tout
            rows.append(f"| {n} | {'pass' if ok else '**fail**'} | {', '.join(steps) or '(no tool)'} | "
                        f"{tin} / {tout} | {seconds} s | {why} |")
            print(f"  run {n}: {'pass' if ok else 'FAIL'} - {why} ({len(steps)} tool calls, {tin}/{tout} tokens)",
                  flush=True)
        summary.append(f"| `{scenario['id']}` | {', '.join(scenario['servers'])} | {passed} / {runs} | "
                       f"{passed * 100 // runs} % | {t_in // runs} / {t_out // runs} |")
        details += [f"## `{scenario['id']}`", "", f"Task: {' '.join(scenario['task'].split())}", "",
                    f"Check: {' '.join(scenario['check'].split())}", "",
                    "| Run | Result | Tools called | Tokens in / out | Time | Check says |",
                    "|---|---|---|---|---|---|", *rows, "",
                    f"Records: `docs/session8/runs/{scenario['id']}-<n>.md`.", ""]
    text = "\n".join(report + summary + [""] + details)
    (out / "scenario-report.md").write_text(text, encoding="utf-8")
    print(f"\nReport written to {out / 'scenario-report.md'}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
