"""Read-only local demo checks. Never print provider secrets or send mail."""
import os
from pathlib import Path
from urllib.parse import urlsplit

import requests
from dotenv import dotenv_values, load_dotenv
from flask import Flask
from sqlalchemy import text

from app.config import configure
from app.extensions import db
from app.m1_users.recovery import mail_client, mail_settings


def database():
    app = Flask(__name__)
    configure(app)
    db.init_app(app)
    with app.app_context():
        columns = set(db.session.execute(text(
            "SELECT table_name, column_name FROM information_schema.columns WHERE table_schema=DATABASE()"
        )).all())
        missing = [(t.name, c.name) for t in db.metadata.sorted_tables for c in t.columns
                   if (t.name, c.name) not in columns]
        if missing:
            print("Missing database columns", missing)
        return bool(columns) and not missing


def smtp_login():
    settings, port, mode, _ = mail_settings()
    with mail_client(settings, port, mode) as client:
        client.login(settings["SMTP_USERNAME"], settings["SMTP_PASSWORD"])
    return True


def main():
    root = Path(__file__).resolve().parent
    load_dotenv(root / ".env")
    frontend = dotenv_values(root.parent / "frontend" / ".env")
    origin = os.getenv("PUBLIC_APP_URL", "http://localhost:5173").rstrip("/")
    if urlsplit(origin).hostname not in {"localhost", "127.0.0.1", "::1"}:
        raise SystemExit("This check is for the local demo only.")

    def fetch(path):
        result = requests.get(origin + path, timeout=10, allow_redirects=False)
        result.raise_for_status()
        return result

    checks = [
        ("Database schema", database),
        ("Frontend live API mode", lambda: frontend.get("VITE_USE_MOCK") != "true"),
        ("Storefront", lambda: 'id="root"' in fetch("/").text),
        ("Backend through frontend", lambda: fetch("/api/health").json().get("database") == "connected"),
        ("Google configured", lambda: any(p["id"] == "google" for p in fetch("/api/auth/providers").json()["providers"])),
        ("Gemini configured", lambda: bool(os.getenv("GEMINI_API_KEY", "").strip())),
        ("Reset email SMTP login", smtp_login),
    ]
    failed = 0
    for name, check in checks:
        try:
            passed = check()
            detail = ""
        except Exception as exc:
            passed = False
            detail = " (" + type(exc).__name__ + ")"
        print(("PASS " if passed else "CHECK ") + name + detail)
        failed += int(not passed)
    return int(bool(failed))


if __name__ == "__main__":
    raise SystemExit(main())
