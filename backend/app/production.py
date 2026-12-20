"""Production-only settings for a same-origin Flask and Vite deployment."""
import os
from datetime import timedelta
from pathlib import Path
from urllib.parse import urlsplit

from flask import request, send_from_directory


def configure_production(app):
    required = ("DB_HOST", "DB_USER", "DB_PASSWORD", "DB_NAME", "DB_PORT",
                "PUBLIC_APP_URL", "JWT_SECRET_KEY", "FLASK_SECRET_KEY")
    missing = [name for name in required if not os.getenv(name, "").strip()]
    if missing:
        raise RuntimeError("Missing production settings: " + ", ".join(missing))
    origin = os.environ["PUBLIC_APP_URL"].rstrip("/")
    parsed = urlsplit(origin)
    if parsed.scheme != "https" or not parsed.hostname or origin != "https://" + parsed.hostname:
        raise RuntimeError("Set PUBLIC_APP_URL to the HTTPS site origin")
    if os.getenv("AUTH_BACKEND_URL", origin).rstrip("/") != origin:
        raise RuntimeError("Use the public HTTPS origin for Google callbacks")
    if os.environ["DB_USER"].strip().lower().split(".")[-1] == "root":
        raise RuntimeError("Use a dedicated application database account")
    if os.getenv("DB_SSL", "").lower() != "true":
        raise RuntimeError("Database TLS is required")
    key = os.environ["FLASK_SECRET_KEY"]
    if len(key) < 32 or key == os.environ["JWT_SECRET_KEY"]:
        raise RuntimeError("Use distinct random session and JWT keys of at least 32 characters")
    app.config.update(
        DEBUG=False, SECRET_KEY=key, TRUSTED_HOSTS=[parsed.hostname],
        SESSION_COOKIE_SECURE=True, SESSION_COOKIE_HTTPONLY=True,
        SESSION_COOKIE_SAMESITE="Lax", JWT_ACCESS_TOKEN_EXPIRES=timedelta(hours=1),
        RATELIMIT_DEFAULT="300 per minute",
    )
    site = Path(app.root_path).parent / "dist"

    @app.get("/")
    def index():
        return send_from_directory(site, "index.html", max_age=0)

    @app.get("/<path:asset>")
    def frontend_asset(asset):
        return send_from_directory(site, asset)

    @app.after_request
    def secure_response(response):
        headers = response.headers
        headers["X-Content-Type-Options"] = "nosniff"
        headers["Referrer-Policy"] = "no-referrer"
        headers["X-Frame-Options"] = "DENY"
        headers["Strict-Transport-Security"] = "max-age=86400"
        headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
        headers["Content-Security-Policy"] = (
            "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
            "img-src 'self' data: https:; object-src 'none'; base-uri 'none'; "
            "frame-ancestors 'none'; form-action 'self'"
        )
        if request.path.startswith("/api/"):
            headers["Cache-Control"] = "no-store"
        return response
