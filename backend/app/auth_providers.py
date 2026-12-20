import os

from flask import current_app

from .extensions import oauth


PROVIDER_LABELS = {
    "google": "Google",
    "facebook": "Facebook",
    "apple": "Apple",
    "microsoft": "Microsoft",
}


def register_oauth_clients(app):
    oauth.init_app(app)

    google_id = os.getenv("GOOGLE_CLIENT_ID", "").strip()
    google_secret = os.getenv("GOOGLE_CLIENT_SECRET", "").strip()
    if google_id and google_secret:
        oauth.register(
            name="google",
            client_id=google_id,
            client_secret=google_secret,
            server_metadata_url="https://accounts.google.com/.well-known/openid-configuration",
            client_kwargs={"scope": "openid email profile"},
        )

def enabled_oauth_providers():
    return [
        {"id": provider, "label": label}
        for provider, label in {"google": "Google"}.items()
        if oauth.create_client(provider) is not None
    ]


def oauth_callback_url(provider):
    base_url = current_app.config["AUTH_BACKEND_URL"].rstrip("/")
    return f"{base_url}/api/auth/{provider}/callback"
