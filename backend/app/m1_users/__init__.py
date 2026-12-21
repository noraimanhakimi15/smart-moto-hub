import re
import time
from flask import session
from datetime import datetime, timezone

from flask import Blueprint, jsonify, request
from flask_jwt_extended import create_access_token, get_jwt_identity, jwt_required
from sqlalchemy.exc import IntegrityError
from werkzeug.security import check_password_hash, generate_password_hash

from ..extensions import db, limiter
from ..models import AuditLog, CustomerAddress, LoyaltyTransaction, Notification, Role, User
from ..utils import current_user_id, record_audit, role_required, to_dict

bp = Blueprint("m1_users", __name__, url_prefix="/api")
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


@bp.get("/users/ping")
def ping():
    return {"module": "m1_users", "status": "ok"}


@bp.post("/users/register")
@limiter.limit("10 per hour")
def register():
    """Public customer registration. Privileged roles are assigned by a manager."""
    data = request.get_json(silent=True) or {}
    if any(data.get(k) is not None and not isinstance(data[k], str) for k in ("email", "password", "full_name", "phone")):
        return jsonify(error="Account details must be text"), 400
    name = (data.get("full_name") or "").strip()
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""
    if not 1 <= len(name) <= 100 or len(email) > 120 or len((data.get("phone") or "").strip()) > 20 or not EMAIL_RE.fullmatch(email) or not 8 <= len(password) <= 128:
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
    )
    db.session.add(user)
    mail = verification.email_ready()
    args = None
    try:
        db.session.flush()
        # Without email settings (e.g. a teammate's laptop) accounts work at once.
        args = verification.issue(user, mail) if mail else None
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
    if args:
        verification.queue(args)
    return jsonify({**user.to_dict(), "verification_required": bool(args)}), 201


@bp.post("/users/login")
@limiter.limit("10 per minute; 100 per hour")
def login():
    data = request.get_json(silent=True) or {}
    if not isinstance(data.get("email"), str) or not isinstance(data.get("password"), str) or len(data["password"]) > 128:
        return jsonify(error="Enter a valid email and password"), 400
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""
    user = User.query.filter_by(email=email).first()
    if not user or not check_password_hash(user.password_hash, password):
        return jsonify(error="Invalid email or password"), 401
    if not user.is_active:
        return jsonify(error="This account is disabled"), 403
    if user.role.name == "customer" and verification.is_pending(user):
        return jsonify(error="Confirm your email first. Open the link we sent to your inbox (check spam too).", code="email_unverified"), 403
    pending = session.pop("google_link", None)
    if data.get("link_google") is True:
        if (user.role.name != "customer" or not pending or pending["id"] != user.id
                or pending["email"] != email or pending["expires"] < time.time()):
            return jsonify(error="Choose Continue with Google again using this account’s email."), 400
        db.session.add(OAuthIdentity(user_id=user.id, provider="google", subject=pending["sub"]))
        try:
            db.session.flush()
        except IntegrityError:
            db.session.rollback()
            return jsonify(error="A Google login is already linked. Try signing in again."), 409
        db.session.add(AuditLog(user_id=user.id, action="UPDATE", entity="auth",
                                entity_id=user.id, detail="Customer linked Google sign-in"))
    token = create_access_token(
        identity=str(user.id), additional_claims={"role": user.role.name, "session_version": session_version(user.id) if user.role.name == "customer" else 0}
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


@bp.put("/users/me")
@jwt_required()
def update_me():
    user = db.session.get(User, current_user_id())
    if not user:
        return jsonify(error="User not found"), 404
    data = request.get_json(silent=True) or {}
    if "full_name" in data:
        name = str(data["full_name"] or "").strip()
        if not name:
            return jsonify(error="Full name cannot be empty"), 400
        user.full_name = name[:100]
    if "phone" in data:
        user.phone = str(data["phone"] or "").strip()[:20] or None
    record_audit("UPDATE", "users", user.id, "Updated own profile")
    db.session.commit()
    return jsonify(user.to_dict())


@bp.post("/users/me/password")
@jwt_required()
def change_my_password():
    user = User.query.filter_by(id=current_user_id()).with_for_update().first()
    data = request.get_json(silent=True) or {}
    current = data.get("current_password") or ""
    new = data.get("new_password") or ""
    if not isinstance(current, str) or len(current) > 128 or not user or not check_password_hash(user.password_hash, current):
        return jsonify(error="Current password is incorrect"), 400
    if not isinstance(new, str) or not 8 <= len(new) <= 128:
        return jsonify(error="New password must be 8-128 characters"), 400
    user.password_hash = generate_password_hash(new)
    token = None
    if user.role.name == "customer":
        version = invalidate_customer_sessions(user.id)
        token = create_access_token(identity=str(user.id), additional_claims={
            "role": "customer", "session_version": version})
    record_audit("UPDATE", "users", user.id, "Changed own password")
    db.session.commit()
    return jsonify(updated=True, access_token=token)


@bp.get("/users/me/addresses")
@role_required("customer")
def my_addresses():
    return jsonify([to_dict(row) for row in CustomerAddress.query.filter_by(user_id=current_user_id()).order_by(CustomerAddress.is_default.desc(), CustomerAddress.id.desc()).all()])


@bp.post("/users/me/addresses")
@role_required("customer")
def add_my_address():
    data = request.get_json(silent=True) or {}
    required = ("recipient_name", "phone", "address_line", "city", "state", "postcode")
    if any(not str(data.get(key) or "").strip() for key in required):
        return jsonify(error="Complete recipient, phone and delivery address details"), 400
    user_id = current_user_id()
    is_default = bool(data.get("is_default")) or not CustomerAddress.query.filter_by(user_id=user_id).first()
    if is_default:
        CustomerAddress.query.filter_by(user_id=user_id).update({CustomerAddress.is_default: False})
    row = CustomerAddress(user_id=user_id, label=str(data.get("label") or "Home")[:40],
        recipient_name=str(data["recipient_name"]).strip()[:100], phone=str(data["phone"]).strip()[:20],
        address_line=str(data["address_line"]).strip()[:255], city=str(data["city"]).strip()[:80],
        state=str(data["state"]).strip()[:80], postcode=str(data["postcode"]).strip()[:12], is_default=is_default)
    db.session.add(row)
    db.session.commit()
    return jsonify(to_dict(row)), 201


@bp.put("/users/me/addresses/<int:address_id>")
@role_required("customer")
def update_my_address(address_id):
    row = CustomerAddress.query.filter_by(id=address_id, user_id=current_user_id()).first()
    if not row:
        return jsonify(error="Address not found"), 404
    data = request.get_json(silent=True) or {}
    for key in ("label", "recipient_name", "phone", "address_line", "city", "state", "postcode"):
        if key in data:
            setattr(row, key, str(data[key] or "").strip())
    if data.get("is_default"):
        CustomerAddress.query.filter_by(user_id=current_user_id()).update({CustomerAddress.is_default: False})
        row.is_default = True
    db.session.commit()
    return jsonify(to_dict(row))


@bp.delete("/users/me/addresses/<int:address_id>")
@role_required("customer")
def delete_my_address(address_id):
    row = CustomerAddress.query.filter_by(id=address_id, user_id=current_user_id()).first()
    if not row:
        return jsonify(error="Address not found"), 404
    db.session.delete(row)
    db.session.commit()
    return "", 204


@bp.get("/users/me/points")
@role_required("customer")
def my_points():
    rows = LoyaltyTransaction.query.filter_by(user_id=current_user_id()).order_by(LoyaltyTransaction.created_at.desc(), LoyaltyTransaction.id.desc()).limit(500).all()
    balance = db.session.query(db.func.sum(LoyaltyTransaction.points)).filter_by(user_id=current_user_id()).scalar() or 0
    return jsonify(balance=int(balance), transactions=[to_dict(row) for row in rows])


@bp.get("/users")
@role_required("manager", "staff", "boss")
def list_users():
    from flask_jwt_extended import get_jwt
    users = User.query.order_by(User.id).limit(1000)
    if get_jwt()["role"] in ("staff", "boss"):
        return jsonify([{"id": u.id, "full_name": u.full_name, "role_id": u.role_id} for u in users])
    return jsonify([user.to_dict() for user in users])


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
        if user.role.name == "customer":
            invalidate_customer_sessions(user.id)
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
@role_required("manager")
def list_audit_logs():
    rows = AuditLog.query.order_by(AuditLog.id.desc()).limit(1000).all()
    return jsonify([to_dict(row) for row in rows])


@bp.get("/notifications")
@jwt_required()
def list_notifications():
    from ..m3_sales import expire_pending_bookings, expire_unpaid_orders
    expire_pending_bookings()
    expire_unpaid_orders()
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


from .recovery import invalidate_customer_sessions, session_version  # registers public recovery routes on bp

from ..auth_providers import enabled_oauth_providers, oauth, oauth_callback_url
from ..models import OAuthIdentity
from authlib.integrations.base_client.errors import OAuthError
from requests.exceptions import RequestException
from flask import current_app, redirect
from urllib.parse import urlencode
from sqlalchemy.exc import IntegrityError
import json
import secrets

@bp.get("/auth/providers")
def auth_providers():
    return jsonify(providers=enabled_oauth_providers())


@bp.get("/auth/<provider>")
def oauth_start(provider):
    session.pop("google_link", None)
    if provider == "google" and current_app.config.get("LOCAL_GOOGLE_CALLBACK_PENDING"):
        return redirect(f"{current_app.config['FRONTEND_URL']}/#/login?oauth_error=callback_busy")
    client = oauth.create_client("google") if provider == "google" else None
    if client is None:
        return jsonify(error="This sign-in provider is not configured."), 503
    try:
        return client.authorize_redirect(oauth_callback_url(provider), prompt="select_account")
    except (OAuthError, RequestException):
        return redirect(f"{current_app.config['FRONTEND_URL']}/#/login?oauth_error=unavailable")


@bp.route("/auth/<provider>/callback", methods=["GET", "POST"])
def oauth_callback(provider):
    client = oauth.create_client("google") if provider == "google" else None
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
    except (OAuthError, RequestException):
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
            if provider == "google" and user.role.name == "customer":
                # Google has confirmed this address, so the account is verified.
                verification.mark_verified(user, "Google")
                db.session.commit()
            if (provider == "google" and user.is_active and user.role.name == "customer"
                    and not OAuthIdentity.query.filter_by(provider="google", user_id=user.id).first()):
                session["google_link"] = dict(id=user.id, email=email, sub=str(subject), expires=time.time()+300)
                return redirect(f"{current_app.config['FRONTEND_URL']}/#/login?oauth_link=google")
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

    if not user.is_active or user.role.name != 'customer':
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
        additional_claims={"role": user.role.name, "session_version": session_version(user.id)},
    )
    callback_query = urlencode({
        "access_token": access_token,
        "user": json.dumps(user.to_dict(), separators=(",", ":")),
    })
    return redirect(f"{current_app.config['FRONTEND_URL']}/#/auth/callback?{callback_query}")

from . import reports  # register customer support routes
from . import verification  # email confirmation routes
from . import close_account  # customers deleting their own account
