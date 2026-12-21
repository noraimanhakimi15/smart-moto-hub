"""Email confirmation for customers who register with a password.

Accounts with a pending row cannot log in until the emailed link is opened.
Google sign-in and a completed password reset also prove the address."""
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage
import secrets
import smtplib

from flask import current_app, jsonify, request

from ..extensions import db, limiter
from ..models import AuditLog, CustomerEmailVerification, Role, User
from . import bp
from .recovery import MAIL_CAPACITY, MAIL_POOL, digest, mail_client, mail_settings

LINK_HOURS = 24
RESEND_WAIT = timedelta(minutes=1)
GENERIC = "If this account still needs confirming, a new link is on its way. Check your inbox and spam folder."


def now():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def email_ready():
    try:
        return mail_settings()
    except ValueError:
        return None


def is_pending(user):
    return db.session.get(CustomerEmailVerification, user.id) is not None


def mark_verified(user, how):
    state = db.session.get(CustomerEmailVerification, user.id)
    if state:
        db.session.delete(state)
        db.session.add(AuditLog(user_id=user.id, action="UPDATE", entity="users", entity_id=user.id, detail=f"Customer email confirmed ({how})"))


def deliver(settings, port, mode, origin, recipient, name, token):
    message = EmailMessage()
    message["From"] = settings["SMTP_FROM"]
    message["To"] = recipient
    message["Subject"] = "Confirm your X-One Motorsport account"
    message.set_content(
        f"Hi {name},\n\nThanks for signing up. Open this link to confirm your email and start shopping:\n\n"
        f"{origin}/#/verify-email?token={token}\n\nThe link works for {LINK_HOURS} hours. "
        "If you did not create this account, you can ignore this email.\n\nX-One Motorsport")
    with mail_client(settings, port, mode) as client:
        client.login(settings["SMTP_USERNAME"], settings["SMTP_PASSWORD"])
        client.send_message(message)


def send_in_background(app, args):
    try:
        deliver(*args)
    except (OSError, smtplib.SMTPException, ValueError):
        app.logger.error("Account confirmation email delivery failed. Check the SMTP settings.")
    finally:
        MAIL_CAPACITY.release()


def issue(user, config):
    """Store a fresh link for the user and queue the email. Call before commit."""
    token = secrets.token_urlsafe(32)
    state = db.session.get(CustomerEmailVerification, user.id) or CustomerEmailVerification(user_id=user.id)
    state.token_digest = digest(token)
    state.requested_at = now()
    state.expires_at = state.requested_at + timedelta(hours=LINK_HOURS)
    db.session.add(state)
    return (*config, user.email, user.full_name, token)


def queue(args):
    if not MAIL_CAPACITY.acquire(blocking=False):
        current_app.logger.error("Account confirmation email skipped: mail queue is full.")
        return
    MAIL_POOL.submit(send_in_background, current_app._get_current_object(), args)


@bp.post("/users/verify-email")
@limiter.limit("20 per minute")
def verify_email():
    token = (request.get_json(silent=True) or {}).get("token")
    invalid = "This confirmation link is invalid or has expired. Log in to get a new one."
    if not isinstance(token, str) or len(token) != 43:
        return jsonify(error=invalid), 400
    state = CustomerEmailVerification.query.filter_by(token_digest=digest(token)).with_for_update().first()
    if not state or state.expires_at <= now():
        return jsonify(error=invalid), 400
    user = db.session.get(User, state.user_id)
    mark_verified(user, "email link")
    db.session.commit()
    return jsonify(message="Your email is confirmed. You can log in now.", email=user.email)


@bp.post("/users/resend-verification")
@limiter.limit("5 per minute")
def resend_verification():
    config = email_ready()
    if not config:
        return jsonify(error="Email is currently unavailable. Contact the shop."), 503
    email = str((request.get_json(silent=True) or {}).get("email") or "").strip().lower()
    user = User.query.join(Role).filter(User.email == email, User.is_active.is_(True), Role.name == "customer").first()
    state = user and CustomerEmailVerification.query.filter_by(user_id=user.id).with_for_update().first()
    if state and now() - state.requested_at >= RESEND_WAIT:
        args = issue(user, config)
        db.session.commit()
        queue(args)
    return jsonify(message=GENERIC)
