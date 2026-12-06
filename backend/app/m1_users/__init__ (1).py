import re

from flask import Blueprint, jsonify, request
from flask_jwt_extended import create_access_token, get_jwt_identity, jwt_required
from werkzeug.security import check_password_hash, generate_password_hash

from ..extensions import db
from ..models import Role, User
from ..utils import role_required

bp = Blueprint("m1_users", __name__, url_prefix="/api/users")

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


@bp.get("/ping")
def ping():
    return {"module": "m1_users", "status": "ok"}


@bp.post("/register")
def register():
    """Public sign-up. Always creates a CUSTOMER (staff are created by admin)."""
    data = request.get_json(silent=True) or {}
    full_name = (data.get("full_name") or "").strip()
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""
    phone = (data.get("phone") or "").strip() or None

    if not full_name:
        return jsonify(error="Full name is required"), 400
    if not EMAIL_RE.match(email):
        return jsonify(error="A valid email is required"), 400
    if len(password) < 8:
        return jsonify(error="Password must be at least 8 characters"), 400
    if User.query.filter_by(email=email).first():
        return jsonify(error="Email is already registered"), 409

    role = Role.query.filter_by(name="customer").first()
    user = User(
        role_id=role.id,
        full_name=full_name,
        email=email,
        phone=phone,
        password_hash=generate_password_hash(password),
    )
    db.session.add(user)
    db.session.commit()
    return jsonify(user.to_dict()), 201


@bp.post("/login")
def login():
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""

    user = User.query.filter_by(email=email).first()
    # Same message for wrong email or wrong password (don't leak which one)
    if not user or not check_password_hash(user.password_hash, password):
        return jsonify(error="Invalid email or password"), 401
    if not user.is_active:
        return jsonify(error="This account is disabled"), 403

    token = create_access_token(
        identity=str(user.id), additional_claims={"role": user.role.name}
    )
    return jsonify(access_token=token, user=user.to_dict())


@bp.get("/me")
@jwt_required()
def me():
    user = db.session.get(User, int(get_jwt_identity()))
    if not user:
        return jsonify(error="User not found"), 404
    return jsonify(user.to_dict())


@bp.get("/")
@role_required("admin")
def list_users():
    """Admin only - proves the role check works."""
    users = User.query.order_by(User.id).all()
    return jsonify([u.to_dict() for u in users])
