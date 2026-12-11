from datetime import date, datetime
from decimal import Decimal
from functools import wraps

from flask import jsonify, request
from flask_jwt_extended import get_jwt, get_jwt_identity, verify_jwt_in_request
from sqlalchemy.exc import IntegrityError, SQLAlchemyError

from .extensions import db
from .models import AuditLog, Notification, Role, User


def role_required(*roles):
    """Protect a route: only logged-in users with one of these roles get in.
    Usage:  @role_required("manager")  or  @role_required("manager", "staff")
    """
    def decorator(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            verify_jwt_in_request()
            role = get_jwt().get("role")
            # Accept existing admin tokens while accounts move to the Manager role.
            allowed = set(roles)
            if "manager" in allowed:
                allowed.add("admin")
            if role not in allowed:
                return jsonify(error="Forbidden: you do not have access"), 403
            return fn(*args, **kwargs)
        return wrapper
    return decorator


def current_user_id():
    identity = get_jwt_identity()
    try:
        return int(identity) if identity is not None else None
    except (TypeError, ValueError):
        return None


def record_audit(action, entity, entity_id=None, detail=None):
    """Add an audit record to the current transaction."""
    db.session.add(AuditLog(
        user_id=current_user_id(),
        action=action,
        entity=entity,
        entity_id=entity_id,
        detail=(detail or "")[:500] or None,
    ))


def notify_user(user_id, category, title, message, *, entity_type=None, entity_id=None, link=None):
    """Queue a role-aware inbox item in the current database transaction."""
    if not user_id:
        return
    db.session.add(Notification(
        user_id=user_id, category=category[:24], title=title[:140], message=message[:500],
        entity_type=(entity_type or None), entity_id=entity_id, link=(link or None),
    ))


def notify_roles(role_names, category, title, message, *, entity_type=None, entity_id=None, link=None, exclude_user_id=None):
    """Notify every active account in the named roles."""
    names = [role_names] if isinstance(role_names, str) else list(role_names)
    recipients = User.query.join(Role).filter(Role.name.in_(names), User.is_active.is_(True)).all()
    for user in recipients:
        if user.id != exclude_user_id:
            notify_user(user.id, category, title, message, entity_type=entity_type, entity_id=entity_id, link=link)


def to_dict(row):
    result = {}
    for column in row.__table__.columns:
        value = getattr(row, column.name)
        if isinstance(value, (datetime, date)):
            value = value.isoformat(sep=" ") if isinstance(value, datetime) else value.isoformat()
        elif isinstance(value, Decimal):
            value = float(value)
        result[column.name] = value
    return result


# Only these catalogue fields are sent to customers and guests.
def catalogue_product(product):
    fields = ("id", "sku", "name", "description", "category_id", "selling_price",
              "stock_qty", "image_url", "catalog_source", "variant_options", "variant_group",
              "variant_label", "is_featured", "is_new_arrival", "promo_price", "is_active",
              "created_at", "updated_at")
    record = to_dict(product)
    return {field: record[field] for field in fields}


def _role_guard(fn, roles):
    return role_required(*roles)(fn) if roles else fn


def register_crud(
    blueprint,
    model,
    path,
    *,
    read_roles=("manager", "staff", "boss"),
    write_roles=("manager", "staff"),
    delete_roles=("manager",),
    public_read=False,
    create_roles=None,
    list_handler=None,
):
    """Register a small, allow-listed CRUD API for a single SQLAlchemy model."""
    endpoint = model.__tablename__.replace("_", "")
    mutable = {
        column.name for column in model.__table__.columns
        if column.name not in {"id", "created_at", "updated_at"}
    }

    def list_rows():
        return jsonify([to_dict(row) for row in model.query.order_by(model.id).limit(1000).all()])

    def create_row():
        payload = request.get_json(silent=True)
        if not isinstance(payload, dict):
            return jsonify(error="A JSON object is required"), 400
        row = model(**{key: value for key, value in payload.items() if key in mutable})
        db.session.add(row)
        try:
            db.session.flush()
            record_audit("CREATE", model.__tablename__, row.id, f"Created {model.__tablename__} record")
            db.session.commit()
            return jsonify(to_dict(row)), 201
        except IntegrityError:
            db.session.rollback()
            return jsonify(error="The record conflicts with existing data or a related record is missing"), 409
        except SQLAlchemyError:
            db.session.rollback()
            return jsonify(error="The record could not be saved"), 400

    def update_row(record_id):
        row = db.session.get(model, record_id)
        if row is None:
            return jsonify(error="Record not found"), 404
        payload = request.get_json(silent=True)
        if not isinstance(payload, dict):
            return jsonify(error="A JSON object is required"), 400
        for key, value in payload.items():
            if key in mutable:
                setattr(row, key, value)
        try:
            record_audit("UPDATE", model.__tablename__, row.id, f"Updated {model.__tablename__} record")
            db.session.commit()
            return jsonify(to_dict(row))
        except IntegrityError:
            db.session.rollback()
            return jsonify(error="The update conflicts with existing data or a related record is missing"), 409
        except SQLAlchemyError:
            db.session.rollback()
            return jsonify(error="The record could not be updated"), 400

    def delete_row(record_id):
        row = db.session.get(model, record_id)
        if row is None:
            return jsonify(error="Record not found"), 404
        try:
            record_audit("DELETE", model.__tablename__, row.id, f"Deleted {model.__tablename__} record")
            db.session.delete(row)
            db.session.commit()
            return "", 204
        except IntegrityError:
            db.session.rollback()
            return jsonify(error="This record is still in use and cannot be deleted"), 409
        except SQLAlchemyError:
            db.session.rollback()
            return jsonify(error="The record could not be deleted"), 400

    list_view = _role_guard(list_handler or list_rows, None if public_read else read_roles)
    blueprint.add_url_rule(path, f"{endpoint}_list", list_view, methods=["GET"])
    blueprint.add_url_rule(path, f"{endpoint}_create", _role_guard(create_row, create_roles if create_roles is not None else write_roles), methods=["POST"])
    blueprint.add_url_rule(f"{path}/<int:record_id>", f"{endpoint}_update", _role_guard(update_row, write_roles), methods=["PUT"])
    blueprint.add_url_rule(f"{path}/<int:record_id>", f"{endpoint}_delete", _role_guard(delete_row, delete_roles), methods=["DELETE"])
