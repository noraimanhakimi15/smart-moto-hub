import os
import secrets
import ssl
from datetime import timedelta
from urllib.parse import quote_plus


def configure(app):
    """Read settings from environment (.env) into the Flask app."""
    user = quote_plus(os.getenv("DB_USER", "root"))
    password = quote_plus(os.getenv("DB_PASSWORD", ""))
    host = os.getenv("DB_HOST", "localhost")
    port = os.getenv("DB_PORT", "3306")
    name = os.getenv("DB_NAME", "smart_moto_hub")

    app.config["SQLALCHEMY_DATABASE_URI"] = (
        f"mysql+pymysql://{user}:{password}@{host}:{port}/{name}"
    )
    app.config["SQLALCHEMY_TRACK_MODIFICATIONS"] = False
    app.config["SQLALCHEMY_ENGINE_OPTIONS"] = {"pool_pre_ping": True, "pool_recycle": 280, "hide_parameters": True}
    if os.getenv("DB_SSL", "false").lower() == "true":  # TiDB Cloud needs TLS
        ctx = ssl.create_default_context(cafile=os.getenv("DB_SSL_CA") or None)
        app.config["SQLALCHEMY_ENGINE_OPTIONS"]["connect_args"] = {"ssl": ctx}
    signing_key = os.getenv("JWT_SECRET_KEY", "")
    if signing_key and (len(signing_key) < 32 or signing_key == "replace_with_a_long_random_secret"):
        raise ValueError("Configure JWT_SECRET_KEY with a random secret of at least 32 characters.")
    app.config["JWT_SECRET_KEY"] = signing_key or secrets.token_urlsafe(48)
    app.config["MAX_CONTENT_LENGTH"] = 256 * 1024
    app.config["RATELIMIT_STORAGE_URI"] = os.getenv("RATELIMIT_STORAGE_URI", "memory://")
    app.config["RATELIMIT_HEADERS_ENABLED"] = True
    app.config["JWT_ACCESS_TOKEN_EXPIRES"] = timedelta(hours=8)
    app.config["JWT_TOKEN_LOCATION"] = ["headers"]
    app.config["COURIER_FEE"] = float(os.getenv("COURIER_FEE", "10"))
    app.config["CORS_ORIGINS"] = [
        origin.strip()
        for origin in os.getenv("CORS_ORIGINS", "http://localhost:5173").split(",")
        if origin.strip()
    ]
