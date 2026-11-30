"""Safeguard (threat list, docs/session7/threat-list.md): secrets stay out of the repository.

Fails if
- .env is not ignored by git, or
- any file that would be committed contains a secret: the current values of our secret
  environment variables (LOGISTICS_API_TOKEN, CHAT_AI_API_KEY, ...), or an assignment like
  TOKEN=<long value>, or an "Authorization: Bearer <long value>" header with a literal value.
"""
import os
import re
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO / "stufe4"))
from logistics_client import load_dotenv  # noqa: E402

SECRET_VARS = ("LOGISTICS_API_TOKEN", "CHAT_AI_API_KEY", "OPENAI_API_KEY",
               "ACCOUNTING_SESSION_TOKEN")  # week 8: the agent's Admin & Identity session
SKIP_DIRS = {".git", ".venv", "venv", "__pycache__", ".pytest_cache", "node_modules"}
SKIP_FILES = {".env"}
TEXT_SUFFIXES = {".py", ".md", ".yaml", ".yml", ".json", ".js", ".html", ".css", ".txt", ".toml", ".example",
                 ".cfg", ".ini", ".sh"}
# A value that looks like a real key: 16+ characters with at least one digit and one letter
# (so placeholders like LOGISTICS_API_TOKEN or <token> do not count).
_VALUE = r"(?=[A-Za-z0-9_\-]*\d)(?=[A-Za-z0-9_\-]*[A-Za-z])[A-Za-z0-9_\-]{16,}"
ASSIGNMENT = re.compile(r"(?i)\b[A-Z_]*(TOKEN|API_KEY|SECRET|PASSWORD)\b[ \t]*[:=][ \t]*['\"]?(" + _VALUE + ")")
BEARER = re.compile(r"Bearer[ \t]+(" + _VALUE + ")")


def committed_files():
    for path in REPO.rglob("*"):
        rel = path.relative_to(REPO)
        if any(part in SKIP_DIRS for part in rel.parts) or path.name in SKIP_FILES or not path.is_file():
            continue
        if path.suffix in TEXT_SUFFIXES or path.name.startswith(".env"):
            yield path, rel


def test_env_file_is_ignored_by_git():
    lines = [l.strip() for l in (REPO / ".gitignore").read_text(encoding="utf-8").splitlines()]
    assert ".env" in lines


def test_no_secret_values_in_repository():
    load_dotenv()
    secrets = {name: os.environ[name] for name in SECRET_VARS if len(os.environ.get(name, "")) >= 8}
    found = []
    for path, rel in committed_files():
        text = path.read_text(encoding="utf-8", errors="ignore")
        for name, value in secrets.items():
            if value in text:
                found.append(f"{rel}: contains the value of {name}")
        for m in ASSIGNMENT.finditer(text):
            found.append(f"{rel}: looks like a hard-coded secret ({m.group(0)[:30]}...)")
        for m in BEARER.finditer(text):
            found.append(f"{rel}: hard-coded Bearer token")
    assert not found, "secrets in files that would be committed:\n" + "\n".join(found)
