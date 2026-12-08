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
    app.config["SQLALCHEMY_ENGINE_OPTIONS"] = {"pool_pre_ping": True, "pool_recycle": 280}
    if os.getenv("DB_SSL", "false").lower() == "true":  # TiDB Cloud needs TLS
        ctx = ssl.create_default_context(cafile=os.getenv("DB_SSL_CA") or None)
        app.config["SQLALCHEMY_ENGINE_OPTIONS"]["connect_args"] = {"ssl": ctx}
    app.config["SECRET_KEY"] = os.getenv("FLASK_SECRET_KEY") or secrets.token_urlsafe(48)
    app.config["JWT_SECRET_KEY"] = os.getenv("JWT_SECRET_KEY") or app.config["SECRET_KEY"]
    app.config["JWT_ACCESS_TOKEN_EXPIRES"] = timedelta(hours=8)
    app.config["JWT_TOKEN_LOCATION"] = ["headers"]
    app.config["FRONTEND_URL"] = os.getenv("FRONTEND_URL", "http://localhost:5173").rstrip("/")
    app.config["BACKEND_URL"] = os.getenv("BACKEND_URL", "http://localhost:5000").rstrip("/")
    app.config["AUTH_BACKEND_URL"] = app.config["BACKEND_URL"]
    app.config["RESEND_API_KEY"] = os.getenv("RESEND_API_KEY", "")
    app.config["EMAIL_FROM"] = os.getenv("EMAIL_FROM", "")
    app.config["EMAIL_VERIFICATION_MAX_AGE"] = 3600
    app.config["PASSWORD_RESET_MAX_AGE"] = 3600
    app.config["SESSION_COOKIE_HTTPONLY"] = True
    app.config["SESSION_COOKIE_SAMESITE"] = "Lax"
    app.config["SESSION_COOKIE_SECURE"] = os.getenv("SESSION_COOKIE_SECURE", "false").lower() == "true"
    app.config["COURIER_FEE"] = float(os.getenv("COURIER_FEE", "10"))
    app.config["CORS_ORIGINS"] = [
        origin.strip()
        for origin in os.getenv("CORS_ORIGINS", "http://localhost:5173").split(",")
        if origin.strip()
    ]
