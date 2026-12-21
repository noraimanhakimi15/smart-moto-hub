"""Single-use customer recovery links delivered by authenticated SMTP."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage
from hashlib import sha256
from hmac import compare_digest
import os
import secrets
import smtplib
import ssl
from threading import BoundedSemaphore
from urllib.parse import urlsplit

from flask import current_app, jsonify, request
from werkzeug.security import generate_password_hash

from ..extensions import db, jwt, limiter
from ..models import AuditLog, CustomerPasswordReset, Role, User
from . import bp

MAIL_POOL = ThreadPoolExecutor(max_workers=2)
MAIL_CAPACITY = BoundedSemaphore(24)
GENERIC = "If this email belongs to an active customer account, a reset link will arrive shortly."


def digest(value):
    return sha256(value.encode("utf-8")).hexdigest()


def invalidate_customer_sessions(user_id):
    state = CustomerPasswordReset.query.filter_by(user_id=user_id).with_for_update().first()
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    if state is None:
        state = CustomerPasswordReset(user_id=user_id, requested_at=now, expires_at=now, session_version=0)
        db.session.add(state)
    state.token_digest = state.credential_digest = None
    state.session_version += 1
    return state.session_version


def session_version(user_id):
    state = db.session.get(CustomerPasswordReset, user_id)
    return state.session_version if state else 0


@jwt.token_in_blocklist_loader
def revoked_session(_header, claims):
    user = db.session.get(User, int(claims["sub"]))
    if not user or not user.is_active or user.role.name != claims.get("role"):
        return True
    return user.role.name == "customer" and claims.get("session_version", 0) != session_version(user.id)


def mail_settings():
    origin = os.getenv("PUBLIC_APP_URL", "http://localhost:5173").rstrip("/")
    parsed = urlsplit(origin)
    local = parsed.hostname in {"localhost", "127.0.0.1", "::1"}
    if not parsed.hostname or parsed.query or parsed.fragment or not (parsed.scheme == "https" or local and parsed.scheme == "http"):
        raise ValueError("Invalid application URL")
    mode = os.getenv("SMTP_SECURITY", "starttls").lower()
    if mode not in {"starttls", "ssl"}:
        raise ValueError("Invalid SMTP security mode")
    settings = {key: os.getenv(key, "") for key in ("SMTP_HOST", "SMTP_USERNAME", "SMTP_PASSWORD", "SMTP_FROM")}
    if settings["SMTP_HOST"].strip().lower() == "smtp.gmail.com":
        settings["SMTP_PASSWORD"] = settings["SMTP_PASSWORD"].replace(" ", "")
        settings["SMTP_FROM"] = settings["SMTP_FROM"] or settings["SMTP_USERNAME"]
    else:
        settings["SMTP_FROM"] = settings["SMTP_FROM"] or os.getenv("EMAIL_FROM") or settings["SMTP_USERNAME"]
    if not all(settings.values()):
        raise ValueError("Email sender is unavailable")
    return settings, int(os.getenv("SMTP_PORT", "465" if mode == "ssl" else "587")), mode, origin


def mail_client(settings, port, mode):
    context = ssl.create_default_context()
    if mode == "ssl":
        return smtplib.SMTP_SSL(settings["SMTP_HOST"], port, timeout=12, context=context)
    client = smtplib.SMTP(settings["SMTP_HOST"], port, timeout=12)
    try:
        client.starttls(context=context)
    except Exception:
        client.close()
        raise
    return client


def deliver(settings, port, mode, origin, recipient, token):
    message = EmailMessage()
    message["From"] = settings["SMTP_FROM"]
    message["To"] = recipient
    message["Subject"] = "Reset your X-One Motorsport password"
    message.set_content(f"Use this link within 20 minutes to choose a new password:\n\n{origin}/#/reset-password?token={token}\n\nIf you did not request this change, you can ignore this email.")
    with mail_client(settings, port, mode) as client:
        client.login(settings["SMTP_USERNAME"], settings["SMTP_PASSWORD"])
        client.send_message(message)


def send_in_background(app, args):
    try:
        deliver(*args)
    except (OSError, smtplib.SMTPException, ValueError):
        app.logger.error("Password reset email delivery failed. Check the SMTP settings.")
    finally:
        MAIL_CAPACITY.release()


@bp.post("/users/forgot-password")
@limiter.limit("10 per minute")
def forgot_password():
    try:
        config = mail_settings()
    except ValueError:
        return jsonify(error="Password recovery email is currently unavailable. Contact the shop."), 503
    data = request.get_json(silent=True) or {}
    email = str(data.get("email") or "").strip().lower()
    if not MAIL_CAPACITY.acquire(blocking=False):
        return jsonify(error="Please try again shortly."), 429
    queued = False
    try:
        user = User.query.join(Role).filter(User.email == email, User.is_active.is_(True), Role.name == "customer").with_for_update().first()
        if user:
            state = CustomerPasswordReset.query.filter_by(user_id=user.id).with_for_update().first()
            now = datetime.now(timezone.utc).replace(tzinfo=None)
            if not state or not state.token_digest or now - state.requested_at >= timedelta(minutes=2):
                if not state:
                    state = CustomerPasswordReset(user_id=user.id)
                    db.session.add(state)
                token = secrets.token_urlsafe(32)
                state.token_digest = digest(token)
                state.credential_digest = digest(user.password_hash)
                state.requested_at = now
                state.expires_at = now + timedelta(minutes=20)
                recipient = user.email
                db.session.commit()
                MAIL_POOL.submit(send_in_background, current_app._get_current_object(), (*config, recipient, token))
                queued = True
        return jsonify(message=GENERIC)
    finally:
        if not queued:
            MAIL_CAPACITY.release()


@bp.post("/users/reset-password")
@limiter.limit("10 per minute")
def reset_password():
    data = request.get_json(silent=True) or {}
    token = data.get("token")
    password = data.get("password")
    invalid = "This reset link is invalid or has expired. Request a new link."
    if not isinstance(token, str) or len(token) != 43:
        return jsonify(error=invalid), 400
    if not isinstance(password, str) or not 8 <= len(password) <= 128:
        return jsonify(error="Use a password between 8 and 128 characters."), 400
    token_hash = digest(token)
    match = db.session.query(CustomerPasswordReset.user_id).filter_by(token_digest=token_hash).scalar()
    if not match:
        return jsonify(error=invalid), 400
    user = User.query.filter_by(id=match, is_active=True).with_for_update().first()
    state = CustomerPasswordReset.query.filter_by(user_id=match, token_digest=token_hash).with_for_update().first()
    if (not user or user.role.name != "customer" or not state
            or state.expires_at <= datetime.now(timezone.utc).replace(tzinfo=None)
            or not compare_digest(state.credential_digest or "", digest(user.password_hash))):
        return jsonify(error=invalid), 400
    user.password_hash = generate_password_hash(password)
    state.token_digest = state.credential_digest = None
    state.session_version += 1
    from .verification import mark_verified
    mark_verified(user, "password reset")  # the reset link proves the address
    db.session.add(AuditLog(user_id=user.id, action="UPDATE", entity="users", entity_id=user.id, detail="Customer reset password by email"))
    db.session.commit()
    return jsonify(message="Your password has been reset. Log in with your new password.")
