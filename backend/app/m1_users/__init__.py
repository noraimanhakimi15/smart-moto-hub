import re
from datetime import datetime, timezone

from flask import Blueprint, jsonify, request
from flask_jwt_extended import create_access_token, get_jwt_identity, jwt_required
from sqlalchemy.exc import IntegrityError
from werkzeug.security import check_password_hash, generate_password_hash

from ..extensions import db
from ..models import AuditLog, Notification, Role, User
from ..utils import current_user_id, record_audit, role_required, to_dict

bp = Blueprint("m1_users", __name__, url_prefix="/api")
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


@bp.get("/users/ping")
def ping():
    return {"module": "m1_users", "status": "ok"}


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
    return jsonify(user.to_dict()), 201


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
