import hashlib
import hmac
import json
import re
import urllib.error
import urllib.request
from urllib.parse import quote

from flask import current_app
from itsdangerous import BadSignature, SignatureExpired, URLSafeTimedSerializer


def _serializer():
    return URLSafeTimedSerializer(
        current_app.config["SECRET_KEY"],
        salt="smart-moto-hub-email-verification-v1",
    )


def _password_reset_serializer():
    return URLSafeTimedSerializer(
        current_app.config["SECRET_KEY"],
        salt="smart-moto-hub-password-reset-v1",
    )


def create_verification_token(user):
    return _serializer().dumps({"user_id": user.id, "email": user.email})


def read_verification_token(token):
    try:
        return _serializer().loads(
            token,
            max_age=current_app.config["EMAIL_VERIFICATION_MAX_AGE"],
        )
    except (BadSignature, SignatureExpired):
        return None


def create_password_reset_token(user):
    password_version = hashlib.sha256(user.password_hash.encode("utf-8")).hexdigest()
    return _password_reset_serializer().dumps({
        "user_id": user.id,
        "email": user.email,
        "password_version": password_version,
    })


def read_password_reset_token(token):
    try:
        return _password_reset_serializer().loads(
            token,
            max_age=current_app.config["PASSWORD_RESET_MAX_AGE"],
        )
    except (BadSignature, SignatureExpired):
        return None


def password_reset_token_matches_user(claims, user):
    if not isinstance(claims, dict) or not isinstance(claims.get("password_version"), str):
        return False
    current_version = hashlib.sha256(user.password_hash.encode("utf-8")).hexdigest()
    return hmac.compare_digest(claims["password_version"], current_version)


def _deliver_email(recipient, subject, html, email_type):
    api_key = current_app.config["RESEND_API_KEY"]
    sender = current_app.config["EMAIL_FROM"]
    if not api_key or not sender:
        raise RuntimeError(f"{email_type.capitalize()} email delivery is not configured.")
    body = json.dumps({
        "from": sender,
        "to": [recipient],
        "subject": subject,
        "html": html,
    }).encode("utf-8")
    email_request = urllib.request.Request(
        "https://api.resend.com/emails",
        data=body,
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
            "User-Agent": "SmartMotoHub/1.0",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(email_request, timeout=10) as response:
            if response.status not in (200, 201):
                raise RuntimeError(f"Email provider did not accept the {email_type} email.")
    except urllib.error.HTTPError as error:
        raw_response = error.read().decode("utf-8", errors="replace").strip()
        try:
            response_body = json.loads(raw_response)
        except json.JSONDecodeError:
            response_body = {}
        if not isinstance(response_body, dict):
            response_body = {}
        detail = response_body.get("message") or response_body.get("name") or raw_response
        if not isinstance(detail, str):
            detail = "request rejected"
        detail = detail or str(error.reason) or "request rejected"
        detail = re.sub(
            r"[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}",
            "[email redacted]",
            detail,
        )
        detail = re.sub(r"\bre_[A-Za-z0-9_-]{8,}\b", "[API key redacted]", detail)
        current_app.logger.warning(
            "Resend rejected %s email (HTTP %s): %s",
            email_type,
            error.code,
            detail[:300],
        )
        raise RuntimeError(f"{email_type.capitalize()} email could not be sent.") from error
    except (urllib.error.URLError, TimeoutError) as error:
        current_app.logger.warning(
            "%s email delivery failed: %s",
            email_type.capitalize(),
            type(error).__name__,
        )
        raise RuntimeError(f"{email_type.capitalize()} email could not be sent.") from error


def send_verification_email(user):
    token = create_verification_token(user)
    verify_url = (
        f"{current_app.config['FRONTEND_URL']}/#/verify-email"
        f"?token={quote(token, safe='')}"
    )
    _deliver_email(
        user.email,
        "Verify your X-One Motorsport account",
        (
            "<p>Thanks for creating an X-One Motorsport account.</p>"
            f'<p><a href="{verify_url}">Verify your email address</a></p>'
            "<p>This link expires in one hour. If you did not create this account, "
            "you can ignore this message.</p>"
        ),
        "verification",
    )


def send_password_reset_email(user):
    token = create_password_reset_token(user)
    reset_url = (
        f"{current_app.config['FRONTEND_URL']}/#/reset-password"
        f"?token={quote(token, safe='')}"
    )
    _deliver_email(
        user.email,
        "Reset your X-One Motorsport password",
        (
            "<p>We received a request to reset the password for your X-One Motorsport account.</p>"
            f'<p><a href="{reset_url}">Reset your password</a></p>'
            "<p>This link expires in one hour and can only be used once. "
            "If you did not request a reset, you can ignore this message.</p>"
        ),
        "password reset",
    )
