"""Customers can delete their own account.

Orders and receipts must stay for the shop's sales and tax records, so the
account is anonymised rather than erased: personal details are removed, the
login stops working, and past orders remain as "Deleted customer"."""
import secrets

from flask import jsonify, request
from flask_jwt_extended import get_jwt
from werkzeug.security import generate_password_hash

from ..extensions import db, limiter
from ..models import (AuditLog, CustomerAddress, CustomerEmailVerification, CustomerPasswordReset, Notification,
                      OAuthIdentity, ReturnRequest, SalesOrder, ServiceBooking, User)
from ..utils import current_user_id, role_required
from . import bp

OPEN_ORDERS = ("PAID", "PROCESSING", "READY_FOR_PICKUP", "SHIPPED")


@bp.post("/users/me/delete")
@role_required("customer")
@limiter.limit("5 per minute")
def delete_my_account():
    from ..m3_sales import expire_unpaid_orders
    expire_unpaid_orders()  # releases stock held by checkouts that were never paid
    user = User.query.filter_by(id=current_user_id()).with_for_update().first()
    if not user or get_jwt().get("role") != "customer":
        return jsonify(error="Only customer accounts can be deleted here"), 403
    typed = str((request.get_json(silent=True) or {}).get("confirm_email") or "").strip().lower()
    if typed != user.email:
        return jsonify(error="Type your account email exactly to confirm."), 400
    waiting = []
    if SalesOrder.query.filter_by(customer_id=user.id, status="PENDING").first():
        waiting.append("an unpaid checkout (it expires in a few minutes)")
    if SalesOrder.query.filter(SalesOrder.customer_id == user.id, SalesOrder.status.in_(OPEN_ORDERS)).first():
        waiting.append("an order that is being prepared or delivered")
    if ServiceBooking.query.filter(ServiceBooking.customer_id == user.id, ServiceBooking.status.in_(("PENDING", "CONFIRMED"))).first():
        waiting.append("an upcoming workshop booking")
    if ReturnRequest.query.filter(ReturnRequest.customer_id == user.id, ReturnRequest.status.in_(("REQUESTED", "APPROVED"))).first():
        waiting.append("a return that is not finished")
    if waiting:
        return jsonify(error=f"You still have {' and '.join(waiting)}. Wait until it is finished, or cancel it, then try again."), 409

    # Delivery details on past orders are personal data the shop no longer needs.
    SalesOrder.query.filter_by(customer_id=user.id).update({"shipping_address": None, "shipping_phone": None})
    for model in (CustomerAddress, OAuthIdentity, Notification):
        model.query.filter_by(user_id=user.id).delete()
    for model in (CustomerPasswordReset, CustomerEmailVerification):
        row = db.session.get(model, user.id)
        if row:
            db.session.delete(row)
    user.full_name = "Deleted customer"
    user.email = f"deleted-{user.id}@deleted.invalid"
    user.phone = None
    user.password_hash = generate_password_hash(secrets.token_urlsafe(32))
    user.is_active = False  # also ends every signed-in session at once
    db.session.add(AuditLog(user_id=user.id, action="DELETE", entity="users", entity_id=user.id,
                            detail="Customer deleted their own account (personal details removed)"))
    db.session.commit()
    return jsonify(message="Your account has been deleted.")
