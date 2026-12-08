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

    facebook_id = os.getenv("FACEBOOK_CLIENT_ID", "").strip()
    facebook_secret = os.getenv("FACEBOOK_CLIENT_SECRET", "").strip()
    if facebook_id and facebook_secret:
        oauth.register(
            name="facebook",
            client_id=facebook_id,
            client_secret=facebook_secret,
            authorize_url="https://www.facebook.com/v21.0/dialog/oauth",
            access_token_url="https://graph.facebook.com/v21.0/oauth/access_token",
            api_base_url="https://graph.facebook.com/v21.0/",
            client_kwargs={"scope": "email,public_profile"},
        )

    apple_id = os.getenv("APPLE_CLIENT_ID", "").strip()
    apple_secret = os.getenv("APPLE_CLIENT_SECRET", "").strip()
    if apple_id and apple_secret:
        oauth.register(
            name="apple",
            client_id=apple_id,
            client_secret=apple_secret,
            server_metadata_url="https://appleid.apple.com/.well-known/openid-configuration",
            client_kwargs={"scope": "openid email name"},
        )

    microsoft_id = os.getenv("MICROSOFT_CLIENT_ID", "").strip()
    microsoft_secret = os.getenv("MICROSOFT_CLIENT_SECRET", "").strip()
    tenant = os.getenv("MICROSOFT_TENANT_ID", "common").strip()
    if microsoft_id and microsoft_secret:
        oauth.register(
            name="microsoft",
            client_id=microsoft_id,
            client_secret=microsoft_secret,
            server_metadata_url=(
                f"https://login.microsoftonline.com/{tenant}/v2.0/"
                ".well-known/openid-configuration"
            ),
            client_kwargs={"scope": "openid email profile"},
        )


def enabled_oauth_providers():
    return [
        {"id": provider, "label": label}
        for provider, label in PROVIDER_LABELS.items()
        if oauth.create_client(provider) is not None
    ]


def oauth_callback_url(provider):
    base_url = current_app.config["AUTH_BACKEND_URL"]
    return f"{base_url}/api/auth/{provider}/callback"
