import json
import secrets
import re
from datetime import datetime, timezone
from urllib.parse import urlencode

from authlib.integrations.base_client.errors import OAuthError
from flask import Blueprint, current_app, jsonify, redirect, request
from flask_jwt_extended import create_access_token, get_jwt_identity, jwt_required
from sqlalchemy.exc import IntegrityError
from werkzeug.security import check_password_hash, generate_password_hash

from ..auth_providers import enabled_oauth_providers, oauth, oauth_callback_url
from ..email_verification import (
    password_reset_token_matches_user,
    read_verification_token,
    read_password_reset_token,
    send_password_reset_email,
    send_verification_email,
)
from ..extensions import db
from ..models import AuditLog, Notification, OAuthIdentity, Role, User
from ..utils import current_user_id, record_audit, role_required, to_dict

bp = Blueprint("m1_users", __name__, url_prefix="/api")
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


@bp.get("/users/ping")
def ping():
    return {"module": "m1_users", "status": "ok"}


@bp.get("/auth/providers")
def auth_providers():
    return jsonify(providers=enabled_oauth_providers())


@bp.get("/auth/<provider>")
def oauth_start(provider):
    client = oauth.create_client(provider)
    if client is None:
        return jsonify(error="This sign-in provider is not configured."), 503
    return client.authorize_redirect(oauth_callback_url(provider))


@bp.route("/auth/<provider>/callback", methods=["GET", "POST"])
def oauth_callback(provider):
    client = oauth.create_client(provider)
    failure_url = f"{current_app.config['FRONTEND_URL']}/#/login?oauth_error=provider_failed"
    if client is None:
        return redirect(failure_url)

    try:
        token = client.authorize_access_token()
        profile = token.get("userinfo")
        if provider == "facebook":
            profile = client.get(
                "me",
                params={"fields": "id,name,email"},
            ).json()
        elif not profile:
            profile = client.userinfo()
    except OAuthError:
        current_app.logger.info("OAuth sign-in failed for provider %s", provider)
        return redirect(failure_url)

    if not isinstance(profile, dict):
        return redirect(failure_url)
    subject = profile.get("sub") or profile.get("id")
    raw_email = profile.get("email") or profile.get("preferred_username")
    email = raw_email.strip().lower() if isinstance(raw_email, str) else ""
    if provider in ("google", "apple"):
        verified_value = profile.get("email_verified")
        email_verified = verified_value is True or str(verified_value).lower() == "true"
    else:
        email_verified = bool(email)
    if not isinstance(subject, (str, int)) or not EMAIL_RE.match(email) or not email_verified:
        return redirect(failure_url)

    identity = OAuthIdentity.query.filter_by(provider=provider, subject=str(subject)).first()
    if identity:
        user = identity.user
    else:
        user = User.query.filter_by(email=email).first()
        if user is not None:
            return redirect(
                f"{current_app.config['FRONTEND_URL']}/#/login"
                "?oauth_error=account_exists"
            )
        role = Role.query.filter_by(name="customer").first()
        if role is None:
            return redirect(failure_url)
        raw_name = profile.get("name")
        display_name = raw_name.strip() if isinstance(raw_name, str) else ""
        display_name = display_name or email.split("@", 1)[0]
        user = User(
            role_id=role.id,
            full_name=display_name[:100],
            email=email,
            password_hash=generate_password_hash(secrets.token_urlsafe(32)),
            email_verified=True,
        )
        db.session.add(user)
        db.session.flush()
        db.session.add(AuditLog(
            user_id=user.id,
            action="CREATE",
            entity="users",
            entity_id=user.id,
            detail=f"Customer registered using {provider}",
        ))
        db.session.add(OAuthIdentity(
            user_id=user.id,
            provider=provider,
            subject=str(subject),
        ))

    if not user.is_active:
        db.session.rollback()
        return redirect(failure_url)
    try:
        db.session.flush()
        db.session.add(AuditLog(
            user_id=user.id,
            action="LOGIN",
            entity="auth",
            entity_id=user.id,
            detail=f"Successful {provider} login",
        ))
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return redirect(failure_url)

    access_token = create_access_token(
        identity=str(user.id),
        additional_claims={"role": user.role.name},
    )
    callback_query = urlencode({
        "access_token": access_token,
        "user": json.dumps(user.to_dict(), separators=(",", ":")),
    })
    return redirect(f"{current_app.config['FRONTEND_URL']}/#/auth/callback?{callback_query}")


@bp.post("/users/register")
def register():
    """Public customer registration. Privileged roles are assigned by a manager."""
    data = request.get_json(silent=True) or {}
    name = (data.get("full_name") or "").strip()
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""
    if not name or not EMAIL_RE.match(email) or not 8 <= len(password) <= 128:
        return jsonify(error="Enter a name, valid email and password of 8-128 characters"), 400
    if User.query.filter_by(email=email).first():
        return jsonify(error="Email is already registered"), 409
    role = Role.query.filter_by(name="customer").first()
    if role is None:
        return jsonify(error="Customer role is missing; load database/seed.sql first"), 503
    user = User(
        role_id=role.id, full_name=name, email=email,
        phone=(data.get("phone") or "").strip() or None,
        password_hash=generate_password_hash(password),
        email_verified=False,
    )
    db.session.add(user)
    try:
        db.session.flush()
        # Registration is public, so there is no JWT actor to read yet.
        db.session.add(AuditLog(
            user_id=user.id,
            action="CREATE",
            entity="users",
            entity_id=user.id,
            detail="Customer registered",
        ))
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return jsonify(error="Email is already registered"), 409
    try:
        send_verification_email(user)
    except RuntimeError:
        current_app.logger.exception("Could not send the account verification email")
        return jsonify(
            error="Account created, but the verification email could not be sent. Check email settings and try resending.",
            verification_pending=True,
        ), 503
    return jsonify(
        user=user.to_dict(),
        verification_required=True,
        message="Check your email for a verification link before signing in.",
    ), 201


@bp.post("/users/verify-email")
def verify_email():
    data = request.get_json(silent=True) or {}
    token = data.get("token")
    if not isinstance(token, str) or not token:
        return jsonify(error="A verification token is required"), 400
    claims = read_verification_token(token)
    if not isinstance(claims, dict):
        return jsonify(error="This verification link is invalid or has expired"), 400
    user = db.session.get(User, claims.get("user_id"))
    if user is None or user.email != claims.get("email"):
        return jsonify(error="This verification link is invalid or has expired"), 400
    if not user.email_verified:
        user.email_verified = True
        db.session.add(AuditLog(
            user_id=user.id,
            action="VERIFY_EMAIL",
            entity="users",
            entity_id=user.id,
            detail="Customer verified email address",
        ))
        db.session.commit()
    return jsonify(verified=True, message="Email verified. You can now sign in.")


@bp.post("/users/resend-verification")
def resend_verification():
    if not current_app.config["RESEND_API_KEY"] or not current_app.config["EMAIL_FROM"]:
        return jsonify(error="Email verification delivery is not configured"), 503
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()
    if not EMAIL_RE.match(email):
        return jsonify(error="Enter a valid email address"), 400
    user = User.query.filter_by(email=email, email_verified=False, is_active=True).first()
    if user:
        try:
            send_verification_email(user)
        except RuntimeError:
            current_app.logger.exception("Could not resend the account verification email")
            return jsonify(error="Verification email could not be sent. Please try again later."), 502
    return jsonify(message="If the account needs verification, a link will be sent shortly.")


@bp.post("/users/forgot-password")
def forgot_password():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify(error="A JSON object is required"), 400
    raw_email = data.get("email")
    email = raw_email.strip().lower() if isinstance(raw_email, str) else ""
    if not EMAIL_RE.match(email):
        return jsonify(error="Enter a valid email address"), 400

    user = User.query.filter_by(email=email, is_active=True).first()
    if user:
        try:
            send_password_reset_email(user)
        except RuntimeError:
            current_app.logger.exception("Could not send a password reset email")
    return jsonify(
        message="If an active account uses that email, a password reset link will be sent shortly."
    ), 202


@bp.post("/users/reset-password")
def reset_password():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify(error="A JSON object is required"), 400
    token = data.get("token")
    password = data.get("password")
    if not isinstance(token, str) or not token:
        return jsonify(error="A password reset token is required"), 400
    if not isinstance(password, str) or not 8 <= len(password) <= 128:
        return jsonify(error="Password must be 8-128 characters"), 400

    claims = read_password_reset_token(token)
    if not isinstance(claims, dict):
        return jsonify(error="This password reset link is invalid or has expired"), 400
    user_id = claims.get("user_id")
    if not isinstance(user_id, int) or isinstance(user_id, bool):
        return jsonify(error="This password reset link is invalid or has expired"), 400
    user = db.session.get(User, user_id)
    if (
        user is None
        or not user.is_active
        or user.email != claims.get("email")
        or not password_reset_token_matches_user(claims, user)
    ):
        return jsonify(error="This password reset link is invalid or has expired"), 400

    user.password_hash = generate_password_hash(password)
    db.session.add(AuditLog(
        user_id=user.id,
        action="RESET_PASSWORD",
        entity="users",
        entity_id=user.id,
        detail="Password reset through email link",
    ))
    db.session.commit()
    return jsonify(message="Password updated. You can now sign in.")


@bp.post("/users/login")
def login():
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""
    user = User.query.filter_by(email=email).first()
    if not user or not check_password_hash(user.password_hash, password):
        return jsonify(error="Invalid email or password"), 401
    if not user.is_active:
        return jsonify(error="This account is disabled"), 403
    if not user.email_verified:
        return jsonify(
            error="Verify your email before signing in.",
            code="email_not_verified",
        ), 403
    token = create_access_token(
        identity=str(user.id), additional_claims={"role": user.role.name}
    )
    # This is a public route: no JWT identity exists until after login. Record
    # the authenticated account directly instead of calling record_audit(),
    # which obtains its actor from the current JWT.
    db.session.add(AuditLog(
        user_id=user.id,
        action="LOGIN",
        entity="auth",
        entity_id=user.id,
        detail="Successful login",
    ))
    db.session.commit()
    return jsonify(access_token=token, user=user.to_dict())


@bp.get("/users/me")
@jwt_required()
def me():
    user = db.session.get(User, int(get_jwt_identity()))
    return (jsonify(user.to_dict()), 200) if user else (jsonify(error="User not found"), 404)


@bp.get("/users")
@role_required("manager", "staff", "boss")
def list_users():
    return jsonify([user.to_dict() for user in User.query.order_by(User.id).limit(1000)])


@bp.post("/users")
@role_required("manager")
def create_user():
    data = request.get_json(silent=True) or {}
    name = (data.get("full_name") or "").strip()
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""
    role = db.session.get(Role, data.get("role_id"))
    if not name or not EMAIL_RE.match(email) or not 8 <= len(password) <= 128 or not role:
        return jsonify(error="Valid name, email, role and 8-128 character password are required"), 400
    user = User(
        role_id=role.id, full_name=name, email=email,
        phone=(data.get("phone") or "").strip() or None,
        is_active=bool(data.get("is_active", True)),
        password_hash=generate_password_hash(password),
    )
    db.session.add(user)
    try:
        db.session.flush()
        record_audit("CREATE", "users", user.id, f"Created {role.name} account")
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return jsonify(error="Email is already registered"), 409
    return jsonify(user.to_dict()), 201


@bp.put("/users/<int:user_id>")
@role_required("manager")
def update_user(user_id):
    user = db.session.get(User, user_id)
    if not user:
        return jsonify(error="User not found"), 404
    data = request.get_json(silent=True) or {}
    if "full_name" in data:
        user.full_name = (data["full_name"] or "").strip()
    if "email" in data:
        email = (data["email"] or "").strip().lower()
        if not EMAIL_RE.match(email):
            return jsonify(error="A valid email is required"), 400
        user.email = email
    if "phone" in data:
        user.phone = (data["phone"] or "").strip() or None
    if "role_id" in data:
        role = db.session.get(Role, data["role_id"])
        if not role:
            return jsonify(error="Role not found"), 400
        user.role_id = role.id
    if "is_active" in data:
        user.is_active = bool(data["is_active"])
    if data.get("password"):
        if not 8 <= len(data["password"]) <= 128:
            return jsonify(error="Password must be 8-128 characters"), 400
        user.password_hash = generate_password_hash(data["password"])
    record_audit("UPDATE", "users", user.id, "Updated user account")
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return jsonify(error="Email is already in use"), 409
    return jsonify(user.to_dict())


@bp.delete("/users/<int:user_id>")
@role_required("manager")
def delete_user(user_id):
    if current_user_id() == user_id:
        return jsonify(error="You cannot delete your own signed-in account"), 409
    user = db.session.get(User, user_id)
    if not user:
        return jsonify(error="User not found"), 404
    record_audit("DELETE", "users", user.id, "Deleted user account")
    db.session.delete(user)
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return jsonify(error="This account is linked to business records; deactivate it instead"), 409
    return "", 204


@bp.get("/roles")
@role_required("manager", "staff")
def list_roles():
    return jsonify([to_dict(role) for role in Role.query.order_by(Role.id)])


@bp.get("/audit-logs")
@role_required("manager", "boss")
def list_audit_logs():
    rows = AuditLog.query.order_by(AuditLog.id.desc()).limit(1000).all()
    return jsonify([to_dict(row) for row in rows])


@bp.get("/notifications")
@jwt_required()
def list_notifications():
    rows = Notification.query.filter_by(user_id=current_user_id()).order_by(
        Notification.created_at.desc(), Notification.id.desc()
    ).limit(100).all()
    return jsonify([to_dict(row) for row in rows])


@bp.post("/notifications/read-all")
@jwt_required()
def read_all_notifications():
    Notification.query.filter_by(user_id=current_user_id(), read_at=None).update(
        {Notification.read_at: datetime.now(timezone.utc).replace(tzinfo=None)},
        synchronize_session=False,
    )
    db.session.commit()
    return jsonify(updated=True)


@bp.post("/notifications/<int:notification_id>/read")
@jwt_required()
def read_notification(notification_id):
    row = Notification.query.filter_by(id=notification_id, user_id=current_user_id()).first()
    if not row:
        return jsonify(error="Notification not found"), 404
    if row.read_at is None:
        row.read_at = datetime.now(timezone.utc).replace(tzinfo=None)
        db.session.commit()
    return jsonify(to_dict(row))
