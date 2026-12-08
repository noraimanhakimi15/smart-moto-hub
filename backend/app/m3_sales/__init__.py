from decimal import Decimal, InvalidOperation
from datetime import datetime, time, timedelta, timezone
import json
import secrets
from urllib.parse import urlparse

from flask import Blueprint, current_app, jsonify, request
from flask_jwt_extended import get_jwt, jwt_required

from ..extensions import db
from ..models import EInvoice, OrderItem, Payment, Product, ReturnRequest, SalesOrder, ServiceBooking, StockMovement, User
from ..utils import current_user_id, notify_roles, notify_user, record_audit, role_required, to_dict

bp = Blueprint("m3_sales", __name__, url_prefix="/api")


@bp.get("/sales/ping")
def ping():
    return {"module": "m3_sales", "status": "ok"}


# Malaysia is UTC+08:00 year-round. Use the standard library fixed offset so
# Windows Python installations do not need an external IANA timezone database.
_SHOP_TZ = timezone(timedelta(hours=8))
_BOOKING_START_HOURS = range(10, 18)
_SANDBOX_BANKS = {
    "MAYBANK": "Maybank2u",
    "CIMB": "CIMB Clicks",
    "PUBLIC_BANK": "Public Bank",
    "RHB": "RHB",
    "BANK_ISLAM": "Bank Islam",
    "BSN": "BSN",
}
_PAYMENT_RESULTS = {"SUCCEEDED", "FAILED", "CANCELLED"}


@bp.get("/bookings")
@jwt_required()
def list_bookings():
    role = get_jwt().get("role")
    query = ServiceBooking.query
    if role == "customer":
        query = query.filter_by(customer_id=current_user_id())
    elif role in {"staff", "manager", "admin", "boss"}:
        if role == "staff":
            query = query.filter((ServiceBooking.staff_id == current_user_id()) | (ServiceBooking.status == "PENDING"))
    else:
        return jsonify(error="Forbidden"), 403
    query = query.order_by(ServiceBooking.scheduled_at.is_(None), ServiceBooking.scheduled_at, ServiceBooking.requested_at)
    return jsonify([to_dict(row) for row in query.limit(1000).all()])


@bp.post("/bookings")
@jwt_required()
def create_booking():
    if get_jwt().get("role") != "customer":
        return jsonify(error="Sign in as a customer to request a booking"), 403
    data = request.get_json(silent=True) or {}
    required = ("customer_name", "phone", "bike_model", "service_type", "description", "requested_at")
    if any(not str(data.get(key) or "").strip() for key in required):
        return jsonify(error="Complete all required booking details"), 400
    try:
        requested = datetime.fromisoformat(str(data["requested_at"]).replace("Z", "+00:00"))
        if requested.tzinfo:
            requested = requested.astimezone(_SHOP_TZ).replace(tzinfo=None)
        current = datetime.now(_SHOP_TZ).replace(tzinfo=None)
        if requested <= current:
            return jsonify(error="Choose a future date and time"), 400
        if requested.date() > (current + timedelta(days=90)).date():
            return jsonify(error="Bookings can be requested up to 90 days ahead"), 400
        if requested.weekday() == 6 or requested.minute != 0 or requested.second or requested.hour not in _BOOKING_START_HOURS:
            return jsonify(error="Choose an available Monday–Saturday hourly slot between 10:00 and 17:00"), 400
        bike_year = int(data["bike_year"]) if data.get("bike_year") else None
        order_id = int(data["order_id"]) if data.get("order_id") else None
    except (TypeError, ValueError):
        return jsonify(error="Choose a valid future date and time and bike year"), 400
    order = db.session.get(SalesOrder, order_id) if order_id else None
    if order_id and (not order or order.customer_id != current_user_id() or order.status not in {"PAID", "PROCESSING", "READY_FOR_PICKUP", "SHIPPED", "DELIVERED", "COMPLETED"}):
        return jsonify(error="Choose one of your paid orders for complimentary installation"), 400
    booking = ServiceBooking(
        customer_id=current_user_id(), order_id=order_id,
        customer_name=str(data["customer_name"]).strip()[:100], phone=str(data["phone"]).strip()[:20],
        bike_model=str(data["bike_model"]).strip()[:100], bike_year=bike_year,
        registration_no=(str(data.get("registration_no") or "").strip()[:20] or None),
        service_type=str(data["service_type"]).strip()[:80], description=str(data["description"]).strip()[:1000],
        requested_at=requested, deposit_amount=Decimal("0.00") if order_id else Decimal("10.00"),
        deposit_status="NOT_REQUIRED" if order_id else "DUE",
    )
    db.session.add(booking)
    db.session.flush()
    record_audit("CREATE", "service_bookings", booking.id, "Customer requested a service booking")
    notify_user(booking.customer_id, "booking", "Booking request received", f"Your {booking.service_type} request is waiting for shop review.", entity_type="booking", entity_id=booking.id, link="/shop/bookings")
    notify_roles(("staff", "manager"), "booking", "New service booking", f"{booking.customer_name} requested {booking.service_type} for {booking.bike_model}.", entity_type="booking", entity_id=booking.id, link="/admin/bookings")
    db.session.commit()
    return jsonify(to_dict(booking)), 201


@bp.get("/payments/sandbox/banks")
def sandbox_payment_banks():
    return jsonify([{"code": code, "label": label} for code, label in _SANDBOX_BANKS.items()])


@bp.post("/payments/sandbox")
@jwt_required()
def create_sandbox_payment():
    if get_jwt().get("role") != "customer":
        return jsonify(error="Sign in as a customer to start a payment"), 403
    data = request.get_json(silent=True) or {}
    target_type = data.get("target_type")
    bank_code = str(data.get("bank_code") or "").upper()
    try:
        target_id = int(data.get("target_id"))
    except (TypeError, ValueError):
        return jsonify(error="Choose a valid order or booking"), 400
    if bank_code not in _SANDBOX_BANKS:
        return jsonify(error="Choose a supported FPX sandbox bank"), 400

    order = None
    booking = None
    if target_type == "ORDER":
        order = SalesOrder.query.filter_by(id=target_id, customer_id=current_user_id()).with_for_update().first()
        if not order:
            return jsonify(error="Order not found"), 404
        if order.order_type != "ONLINE" or order.status != "PENDING":
            return jsonify(error="Only pending online orders can be paid"), 409
        amount = Decimal(str(order.total_amount))
    elif target_type == "BOOKING_DEPOSIT":
        booking = ServiceBooking.query.filter_by(id=target_id, customer_id=current_user_id()).with_for_update().first()
        if not booking:
            return jsonify(error="Booking not found"), 404
        if booking.status != "PENDING" or booking.deposit_status != "DUE" or booking.deposit_amount <= 0:
            return jsonify(error="This booking does not have a payable deposit"), 409
        amount = Decimal(str(booking.deposit_amount))
    else:
        return jsonify(error="Choose an order or booking deposit"), 400
    if amount <= 0:
        return jsonify(error="Payment amount must be greater than zero"), 400

    pending_query = Payment.query.filter_by(user_id=current_user_id(), status="PENDING")
    pending_query = pending_query.filter_by(order_id=target_id) if order else pending_query.filter_by(booking_id=target_id)
    pending = pending_query.order_by(Payment.id.desc()).with_for_update().first()
    if pending and pending.bank_code == bank_code:
        db.session.commit()
        return jsonify(to_dict(pending))
    if pending:
        pending.status = "CANCELLED"
        pending.failure_reason = "Replaced with a new bank selection"
        pending.completed_at = datetime.now(_SHOP_TZ).replace(tzinfo=None)
        record_audit("UPDATE", "payments", pending.id, "Replaced with a different FPX sandbox bank")

    payment = Payment(
        user_id=current_user_id(),
        order_id=order.id if order else None,
        booking_id=booking.id if booking else None,
        provider="FPX_SANDBOX",
        bank_code=bank_code,
        amount=amount,
        currency="MYR",
        status="PENDING",
        gateway_reference=f"SMH-{secrets.token_hex(8).upper()}",
    )
    db.session.add(payment)
    db.session.flush()
    record_audit("CREATE", "payments", payment.id, f"Started FPX sandbox payment via {bank_code}")
    db.session.commit()
    return jsonify(to_dict(payment)), 201


@bp.get("/payments/<int:payment_id>")
@jwt_required()
def get_sandbox_payment(payment_id):
    if get_jwt().get("role") != "customer":
        return jsonify(error="Forbidden"), 403
    payment = Payment.query.filter_by(id=payment_id, user_id=current_user_id()).first()
    if not payment:
        return jsonify(error="Payment not found"), 404
    return jsonify(to_dict(payment))


@bp.post("/payments/<int:payment_id>/sandbox-result")
@jwt_required()
def complete_sandbox_payment(payment_id):
    if get_jwt().get("role") != "customer":
        return jsonify(error="Forbidden"), 403
    data = request.get_json(silent=True) or {}
    result = data.get("result")
    if result not in _PAYMENT_RESULTS:
        return jsonify(error="Choose a valid sandbox payment result"), 400

    payment = Payment.query.filter_by(id=payment_id, user_id=current_user_id()).with_for_update().first()
    if not payment:
        return jsonify(error="Payment not found"), 404
    if payment.status != "PENDING":
        if payment.status == result:
            return jsonify(payment=to_dict(payment))
        return jsonify(error="This payment attempt has already finished"), 409

    now = datetime.now(_SHOP_TZ).replace(tzinfo=None)
    if result != "SUCCEEDED":
        payment.status = result
        payment.failure_reason = "Sandbox bank declined the authorization" if result == "FAILED" else "Customer cancelled the authorization"
        payment.completed_at = now
        record_audit("UPDATE", "payments", payment.id, f"FPX sandbox payment {result.lower()}")
        db.session.commit()
        return jsonify(payment=to_dict(payment))

    order = None
    booking = None
    failure_reason = None
    if payment.order_id:
        order = SalesOrder.query.filter_by(id=payment.order_id, customer_id=payment.user_id).with_for_update().first()
        if not order or order.order_type != "ONLINE" or order.status != "PENDING":
            failure_reason = "This order is no longer payable"
        elif Decimal(str(order.total_amount)) != Decimal(str(payment.amount)):
            failure_reason = "The order amount changed; start a new payment"
        else:
            items = OrderItem.query.filter_by(order_id=order.id).all()
            quantities = {}
            for item in items:
                quantities[item.product_id] = quantities.get(item.product_id, 0) + item.quantity
            products = []
            for product_id, quantity in sorted(quantities.items()):
                product = Product.query.filter_by(id=product_id, is_active=True).with_for_update().first()
                if not product or product.stock_qty < quantity:
                    failure_reason = "One or more products no longer have enough stock"
                    break
                products.append((product, quantity))
            if not failure_reason and not products:
                failure_reason = "This order has no payable items"
            if not failure_reason:
                for product, quantity in products:
                    product.stock_qty -= quantity
                    db.session.add(StockMovement(
                        product_id=product.id, user_id=payment.user_id,
                        movement_type="OUT", quantity=quantity,
                        reference=f"ORD-{order.id}", note=f"FPX sandbox payment via {payment.bank_code}",
                    ))
                order.status = "PROCESSING"
                _invoice_for(order)
                record_audit("UPDATE", "orders", order.id, "FPX sandbox payment approved")
                notify_user(order.customer_id, "sales", "Payment complete · order processing", f"Order ORD-{order.id} is paid and waiting for the shop to prepare it.", entity_type="order", entity_id=order.id, link="/shop/orders")
                notify_roles(("staff", "manager"), "sales", "Paid web order needs packing", f"ORD-{order.id} is paid and ready to prepare for {order.delivery_method.lower()}.", entity_type="order", entity_id=order.id, link="/admin/orders")
                notify_roles("boss", "sales", "Online sale recorded", f"ORD-{order.id} recorded a sandbox sale of RM{Decimal(str(order.total_amount)):.2f}.", entity_type="order", entity_id=order.id, link="/admin/sales-report")
    elif payment.booking_id:
        booking = ServiceBooking.query.filter_by(id=payment.booking_id, customer_id=payment.user_id).with_for_update().first()
        if not booking or booking.status != "PENDING" or booking.deposit_status != "DUE":
            failure_reason = "This booking deposit is no longer payable"
        elif Decimal(str(booking.deposit_amount)) != Decimal(str(payment.amount)):
            failure_reason = "The booking deposit changed; start a new payment"
        else:
            booking.deposit_status = "PAID"
            record_audit("UPDATE", "service_bookings", booking.id, f"FPX sandbox deposit paid via {payment.bank_code}")
            notify_user(booking.customer_id, "booking", "Consultation deposit recorded", f"The RM{Decimal(str(booking.deposit_amount)):.2f} sandbox deposit is recorded for booking BK-{booking.id}.", entity_type="booking", entity_id=booking.id, link="/shop/bookings")
            notify_roles(("staff", "manager"), "booking", "Deposit received", f"Booking BK-{booking.id} has its consultation deposit recorded.", entity_type="booking", entity_id=booking.id, link="/admin/bookings")
    else:
        failure_reason = "Payment has no payable order or booking"

    payment.status = "FAILED" if failure_reason else "SUCCEEDED"
    payment.failure_reason = failure_reason
    payment.completed_at = now
    record_audit("UPDATE", "payments", payment.id, f"FPX sandbox payment {payment.status.lower()}")
    db.session.commit()
    response = {"payment": to_dict(payment)}
    if order:
        response["order"] = to_dict(order)
    if booking:
        response["booking"] = to_dict(booking)
    return jsonify(response)


@bp.put("/bookings/<int:booking_id>/decision")
@role_required("manager", "staff")
def decide_booking(booking_id):
    booking = ServiceBooking.query.filter_by(id=booking_id).with_for_update().first()
    if not booking:
        return jsonify(error="Booking not found"), 404
    if booking.status != "PENDING":
        return jsonify(error="This request has already been handled"), 409
    data = request.get_json(silent=True) or {}
    decision = data.get("status")
    if decision == "REJECTED":
        booking.status = "REJECTED"
        if booking.deposit_status == "PAID":
            booking.deposit_status = "REFUND_PENDING"
    elif decision == "CONFIRMED":
        if booking.deposit_amount > 0 and booking.deposit_status != "PAID":
            return jsonify(error="The customer must pay the RM10 consultation deposit before confirmation"), 409
        try:
            duration = int(data.get("duration_minutes"))
            scheduled = datetime.fromisoformat(str(data.get("scheduled_at") or booking.requested_at.isoformat()))
            if scheduled.tzinfo:
                scheduled = scheduled.astimezone(_SHOP_TZ).replace(tzinfo=None)
            if duration < 15 or duration > 480 or scheduled <= datetime.now(_SHOP_TZ).replace(tzinfo=None):
                raise ValueError
            if scheduled.weekday() == 6 or scheduled.minute != 0 or scheduled.hour not in _BOOKING_START_HOURS:
                raise ValueError
            if end_time := (scheduled + timedelta(minutes=duration)).time():
                if end_time > time(18, 0):
                    raise ValueError
        except (TypeError, ValueError):
            return jsonify(error="Choose a future shop slot and duration from 15 to 480 minutes"), 400
        end = scheduled + timedelta(minutes=duration)
        # Serialize claims for the same staff account to prevent two concurrent
        # accept actions from booking overlapping time on that staff member.
        User.query.filter_by(id=current_user_id()).with_for_update().first()
        active = ServiceBooking.query.filter_by(staff_id=current_user_id(), status="CONFIRMED").with_for_update().all()
        for other in active:
            other_start = other.scheduled_at
            other_end = other_start + timedelta(minutes=other.duration_minutes or 60)
            if scheduled < other_end and end > other_start:
                return jsonify(error="That time overlaps another booking in your timetable"), 409
        booking.staff_id = current_user_id()
        booking.scheduled_at = scheduled
        booking.duration_minutes = duration
        booking.status = "CONFIRMED"
    else:
        return jsonify(error="Choose CONFIRMED or REJECTED"), 400
    record_audit("UPDATE", "service_bookings", booking.id, f"Booking {booking.status.lower()} by staff")
    if booking.status == "CONFIRMED":
        notify_user(booking.customer_id, "booking", "Service booking confirmed", f"Your {booking.service_type} booking is confirmed for {booking.scheduled_at:%a, %d %b at %H:%M}.", entity_type="booking", entity_id=booking.id, link="/shop/bookings")
        notify_user(booking.staff_id, "booking", "Booking assigned to you", f"BK-{booking.id}: {booking.service_type} for {booking.bike_model} is in your timetable.", entity_type="booking", entity_id=booking.id, link="/admin/bookings")
    else:
        notify_user(booking.customer_id, "booking", "Booking request declined", f"The shop could not accept booking BK-{booking.id}. Contact the shop to discuss another time.", entity_type="booking", entity_id=booking.id, link="/shop/bookings")
    notify_roles("manager", "booking", f"Booking {booking.status.lower()}", f"BK-{booking.id} was {booking.status.lower()} by {get_jwt().get('role')}.", entity_type="booking", entity_id=booking.id, link="/admin/bookings", exclude_user_id=current_user_id())
    db.session.commit()
    return jsonify(to_dict(booking))


def _invoice_for(order):
    invoice = EInvoice.query.filter_by(order_id=order.id).first()
    if invoice:
        return invoice
    customer = db.session.get(User, order.customer_id) if order.customer_id else None
    total = Decimal(str(order.total_amount))
    invoice = EInvoice(
        order_id=order.id,
        invoice_no=f"INV-{order.created_at.year if order.created_at else 2026}-{order.id:06d}",
        buyer_name=customer.full_name if customer else "General Public",
        buyer_tin="EI00000000010",
        total_excl_tax=total,
        tax_amount=Decimal("0.00"),
        total_incl_tax=total,
        status="VALID (sandbox)",
    )
    db.session.add(invoice)
    return invoice


@bp.get("/orders")
@jwt_required()
def list_orders():
    role = get_jwt().get("role")
    query = SalesOrder.query.order_by(SalesOrder.id)
    if role == "customer":
        query = query.filter_by(customer_id=current_user_id())
    elif role not in {"admin", "manager", "staff", "boss"}:
        return jsonify(error="Forbidden"), 403
    return jsonify([to_dict(row) for row in query.limit(1000).all()])


@bp.post("/orders")
@jwt_required()
def create_order():
    data = request.get_json(silent=True) or {}
    role = get_jwt().get("role")
    order_type = data.get("order_type")
    if order_type not in {"POS", "ONLINE"}:
        return jsonify(error="order_type must be POS or ONLINE"), 400
    if order_type == "POS" and role not in {"admin", "manager", "staff"}:
        return jsonify(error="Only shop staff can create POS sales"), 403
    if order_type == "ONLINE" and role != "customer":
        return jsonify(error="Sign in as a customer to place an online order"), 403
    items = data.get("items")
    if not isinstance(items, list) or not items:
        return jsonify(error="Add at least one item to the order"), 400

    normalized = {}
    for item in items:
        try:
            product_id = int(item.get("product_id"))
            quantity = int(item.get("quantity"))
        except (AttributeError, TypeError, ValueError):
            return jsonify(error="Each order item needs a product and quantity"), 400
        if quantity < 1 or quantity > 100:
            return jsonify(error="Order quantities must be between 1 and 100"), 400
        options = item.get("selected_options") or {}
        if not isinstance(options, dict) or any(not isinstance(key, str) or not isinstance(value, str) for key, value in options.items()):
            return jsonify(error="Product options must be text selections"), 400
        options_key = json.dumps(options, sort_keys=True, separators=(",", ":"))
        key = (product_id, options_key)
        normalized[key] = (normalized.get(key, (0, options))[0] + quantity, options)

    delivery = data.get("delivery_method", "PICKUP")
    if order_type == "ONLINE" and delivery not in {"PICKUP", "COURIER"}:
        return jsonify(error="Choose PICKUP or COURIER delivery"), 400
    shipping_address = str(data.get("shipping_address") or "").strip()
    shipping_phone = str(data.get("shipping_phone") or "").strip()
    phone_digits = "".join(character for character in shipping_phone if character.isdigit())
    if order_type == "ONLINE" and delivery == "COURIER" and (len(shipping_address) < 10 or not 8 <= len(phone_digits) <= 15):
        return jsonify(error="Enter a complete delivery address and valid contact phone for courier delivery"), 400
    shipping = Decimal(str(current_app.config.get("COURIER_FEE", 10) if delivery == "COURIER" else 0))
    payment_method = data.get("payment_method") if order_type == "POS" else "FPX_SANDBOX"

    try:
        subtotal = Decimal("0.00")
        loaded = []
        product_quantities = {}
        for (product_id, _), (quantity, _) in normalized.items():
            product_quantities[product_id] = product_quantities.get(product_id, 0) + quantity
        checked_products = {}
        for product_id in sorted(product_quantities):
            product = Product.query.filter_by(id=product_id, is_active=True).with_for_update().first()
            if product is None:
                db.session.rollback()
                return jsonify(error=f"Product {product_id} is unavailable"), 404
            if order_type == "POS" and product.stock_qty < product_quantities[product_id]:
                db.session.rollback()
                return jsonify(error=f"Not enough stock for {product.name}"), 409
            checked_products[product_id] = product

        for (product_id, _), (quantity, options) in sorted(normalized.items()):
            product = checked_products[product_id]
            available_options = product.variant_options or {}
            if set(options) != set(available_options) or any(key not in available_options or value not in available_options[key] for key, value in options.items()):
                db.session.rollback()
                return jsonify(error=f"Choose valid options for {product.name}"), 400
            subtotal += Decimal(str(product.selling_price)) * quantity
            loaded.append((product, quantity, options))

        total = subtotal + shipping
        order = SalesOrder(
            customer_id=current_user_id() if order_type == "ONLINE" else None,
            staff_id=current_user_id() if order_type == "POS" else None,
            order_type=order_type,
            status="COMPLETED" if order_type == "POS" else "PENDING",
            payment_method=payment_method,
            delivery_method=delivery if order_type == "ONLINE" else "PICKUP",
            shipping_address=shipping_address if delivery == "COURIER" else None,
            shipping_phone=shipping_phone if delivery == "COURIER" else None,
            total_amount=total,
        )
        db.session.add(order)
        db.session.flush()
        for product, quantity, options in loaded:
            db.session.add(OrderItem(
                order_id=order.id,
                product_id=product.id,
                quantity=quantity,
                unit_price=product.selling_price,
                unit_cost=product.cost_price,
                selected_options=options,
            ))
            if order_type == "POS":
                product.stock_qty -= quantity
                db.session.add(StockMovement(
                    product_id=product.id, user_id=current_user_id(),
                    movement_type="OUT", quantity=quantity,
                    reference=f"ORD-{order.id}", note="POS sale",
                ))
        if order_type == "POS":
            _invoice_for(order)
        record_audit("CREATE", "orders", order.id, f"Created {order_type} order")
        db.session.commit()
        return jsonify(to_dict(order)), 201
    except (InvalidOperation, ValueError):
        db.session.rollback()
        return jsonify(error="The order contains an invalid amount"), 400


@bp.post("/orders/<int:order_id>/cancel")
@jwt_required()
def cancel_customer_pending_order(order_id):
    order = db.session.get(SalesOrder, order_id)
    if not order or order.customer_id != current_user_id():
        return jsonify(error="Order not found"), 404
    if get_jwt().get("role") != "customer":
        return jsonify(error="Only the customer can cancel this pending checkout"), 403
    if order.order_type != "ONLINE" or order.status != "PENDING":
        return jsonify(error="Only a pending online checkout can be cancelled"), 409
    order.status = "CANCELLED"
    now = datetime.now(_SHOP_TZ).replace(tzinfo=None)
    pending_payments = Payment.query.filter_by(order_id=order.id, status="PENDING").with_for_update().all()
    for payment in pending_payments:
        payment.status = "CANCELLED"
        payment.failure_reason = "Customer cancelled the pending order"
        payment.completed_at = now
        record_audit("UPDATE", "payments", payment.id, "FPX sandbox payment cancelled with pending order")
    record_audit("UPDATE", "orders", order.id, "Customer cancelled pending checkout")
    notify_roles(("staff", "manager"), "sales", "Online checkout cancelled", f"Customer cancelled pending order ORD-{order.id}.", entity_type="order", entity_id=order.id, link="/admin/orders")
    db.session.commit()
    return jsonify(to_dict(order))


@bp.get("/returns")
@jwt_required()
def list_return_requests():
    role = get_jwt().get("role")
    query = ReturnRequest.query.order_by(ReturnRequest.created_at.desc(), ReturnRequest.id.desc())
    if role == "customer":
        query = query.filter_by(customer_id=current_user_id())
    elif role not in {"staff", "manager", "admin", "boss"}:
        return jsonify(error="Forbidden"), 403
    return jsonify([to_dict(row) for row in query.limit(1000).all()])


@bp.post("/orders/<int:order_id>/returns")
@jwt_required()
def create_return_request(order_id):
    if get_jwt().get("role") != "customer":
        return jsonify(error="Sign in as a customer to request a return"), 403
    order = SalesOrder.query.filter_by(id=order_id, customer_id=current_user_id()).first()
    if not order:
        return jsonify(error="Order not found"), 404
    if order.order_type != "ONLINE" or order.status not in {"DELIVERED", "COMPLETED"}:
        return jsonify(error="Returns can be requested after an online order is delivered or completed"), 409
    cutoff = order.delivered_at or order.created_at
    now = datetime.now(_SHOP_TZ).replace(tzinfo=None)
    if cutoff and cutoff < now - timedelta(days=7):
        return jsonify(error="Demo return requests must be submitted within 7 days of delivery or completion"), 409
    data = request.get_json(silent=True) or {}
    try:
        order_item_id = int(data.get("order_item_id"))
        quantity = int(data.get("quantity"))
    except (TypeError, ValueError):
        return jsonify(error="Choose an order item and a valid quantity"), 400
    reason = str(data.get("reason") or "").strip()
    description = str(data.get("description") or "").strip()
    evidence_url = str(data.get("evidence_url") or "").strip()
    allowed_reasons = {"Wrong item or variation", "Damaged or defective", "Missing item or parts", "No longer needed", "Other"}
    if reason not in allowed_reasons or not description or len(description) > 1000 or len(evidence_url) > 500:
        return jsonify(error="Choose a reason and describe the issue (up to 1,000 characters)"), 400
    if evidence_url:
        parsed_url = urlparse(evidence_url)
        if parsed_url.scheme not in {"http", "https"} or not parsed_url.netloc or parsed_url.username or parsed_url.password:
            return jsonify(error="Evidence must be a public HTTP or HTTPS link"), 400
    item = OrderItem.query.filter_by(id=order_item_id, order_id=order.id).with_for_update().first()
    if not item or quantity < 1:
        return jsonify(error="Choose an item from this order and a positive quantity"), 400
    active = ReturnRequest.query.filter(
        ReturnRequest.order_item_id == item.id,
        ReturnRequest.status.in_(["REQUESTED", "APPROVED", "REFUNDED"]),
    ).all()
    already_requested = sum(row.quantity for row in active)
    if quantity + already_requested > item.quantity:
        return jsonify(error="Return quantity cannot exceed the unreturned quantity purchased"), 409
    row = ReturnRequest(
        order_id=order.id, order_item_id=item.id, customer_id=current_user_id(), quantity=quantity,
        reason=reason, description=description, evidence_url=evidence_url or None,
    )
    db.session.add(row)
    db.session.flush()
    record_audit("CREATE", "return_requests", row.id, f"Return requested for order ORD-{order.id}")
    notify_roles(("staff", "manager"), "returns", "Return request needs review", f"ORD-{order.id}: {reason} · {quantity} item(s).", entity_type="return", entity_id=row.id, link="/admin/returns")
    db.session.commit()
    return jsonify(to_dict(row)), 201


@bp.put("/returns/<int:return_id>/decision")
@role_required("manager", "staff")
def decide_return_request(return_id):
    row = ReturnRequest.query.filter_by(id=return_id).with_for_update().first()
    if not row:
        return jsonify(error="Return request not found"), 404
    if row.status != "REQUESTED":
        return jsonify(error="This return request has already been reviewed"), 409
    data = request.get_json(silent=True) or {}
    status = data.get("status")
    if status not in {"APPROVED", "REJECTED"}:
        return jsonify(error="Choose APPROVED or REJECTED"), 400
    row.status = status
    row.reviewed_by = current_user_id()
    row.reviewed_at = datetime.now(_SHOP_TZ).replace(tzinfo=None)
    row.staff_note = str(data.get("staff_note") or "").strip()[:500] or None
    if status == "APPROVED":
        item = db.session.get(OrderItem, row.order_item_id)
        row.refund_amount = Decimal(str(item.unit_price)) * row.quantity
    record_audit("UPDATE", "return_requests", row.id, f"Return request {status.lower()}")
    notify_user(row.customer_id, "returns", f"Return request {status.lower()}", f"Your return request for ORD-{row.order_id} was {status.lower()} by the shop.", entity_type="return", entity_id=row.id, link="/shop/returns")
    db.session.commit()
    return jsonify(to_dict(row))


@bp.post("/returns/<int:return_id>/simulate-refund")
@role_required("manager", "staff")
def simulate_return_refund(return_id):
    row = ReturnRequest.query.filter_by(id=return_id).with_for_update().first()
    if not row:
        return jsonify(error="Return request not found"), 404
    if row.status == "REFUNDED":
        return jsonify(return_request=to_dict(row), refund="SIMULATED")
    if row.status != "APPROVED":
        return jsonify(error="Approve the return request before recording a demo refund"), 409
    row.status = "REFUNDED"
    row.refunded_at = datetime.now(_SHOP_TZ).replace(tzinfo=None)
    record_audit("UPDATE", "return_requests", row.id, f"Simulated refund RM{Decimal(str(row.refund_amount)):.2f} for ORD-{row.order_id}")
    notify_user(row.customer_id, "returns", "Demo refund recorded", f"A simulated refund of RM{Decimal(str(row.refund_amount)):.2f} was recorded for ORD-{row.order_id}.", entity_type="return", entity_id=row.id, link="/shop/returns")
    db.session.commit()
    return jsonify(return_request=to_dict(row), refund="SIMULATED")


@bp.post("/orders/<int:order_id>/void")
@role_required("manager")
def void_pos_order(order_id):
    order = SalesOrder.query.filter_by(id=order_id).with_for_update().first()
    if not order:
        return jsonify(error="Order not found"), 404
    if order.order_type != "POS" or order.status != "COMPLETED":
        return jsonify(error="Only a completed POS sale can be voided"), 409
    data = request.get_json(silent=True) or {}
    reason = str(data.get("reason") or "").strip()
    if not reason:
        return jsonify(error="Enter a reason for voiding this sale"), 400
    for item in OrderItem.query.filter_by(order_id=order.id).all():
        product = Product.query.filter_by(id=item.product_id).with_for_update().first()
        if product:
            product.stock_qty += item.quantity
            db.session.add(StockMovement(
                product_id=product.id, user_id=current_user_id(),
                movement_type="IN", quantity=item.quantity,
                reference=f"ORD-{order.id}", note=f"Voided POS sale: {reason[:180]}",
            ))
    invoice = EInvoice.query.filter_by(order_id=order.id).first()
    if invoice:
        invoice.status = "VOID (sandbox)"
    order.status = "CANCELLED"
    record_audit("VOID", "orders", order.id, f"Voided POS sale: {reason[:450]}")
    db.session.commit()
    return jsonify(to_dict(order))


@bp.put("/orders/<int:order_id>")
@role_required("manager", "staff")
def update_order(order_id):
    order = db.session.get(SalesOrder, order_id)
    if not order:
        return jsonify(error="Order not found"), 404
    data = request.get_json(silent=True) or {}
    status = data.get("status")
    if status not in {"READY_FOR_PICKUP", "SHIPPED", "DELIVERED", "COMPLETED", "CANCELLED"}:
        return jsonify(error="Choose a valid fulfilment status"), 400
    if order.status == "CANCELLED":
        return jsonify(error="A cancelled order cannot be changed"), 409
    if order.status == status:
        return jsonify(to_dict(order))
    if status == "READY_FOR_PICKUP":
        if order.order_type != "ONLINE" or order.delivery_method != "PICKUP" or order.status != "PROCESSING":
            return jsonify(error="Only a processing shop-pickup order can be marked ready for pickup"), 409
    elif status == "SHIPPED":
        tracking_number = str(data.get("tracking_number") or "").strip()
        if order.order_type != "ONLINE" or order.delivery_method != "COURIER" or order.status != "PROCESSING":
            return jsonify(error="Only a processing courier order can be marked shipped"), 409
        if not tracking_number or len(tracking_number) > 100:
            return jsonify(error="Enter a valid tracking number before shipping"), 400
        order.tracking_number = tracking_number
        order.shipped_at = datetime.now(_SHOP_TZ).replace(tzinfo=None)
    elif status == "DELIVERED":
        if order.status != "SHIPPED":
            return jsonify(error="Only a shipped order can be marked delivered"), 409
        order.delivered_at = datetime.now(_SHOP_TZ).replace(tzinfo=None)
    elif status == "COMPLETED":
        if order.order_type == "ONLINE" and order.delivery_method == "PICKUP" and order.status != "READY_FOR_PICKUP":
            return jsonify(error="A shop-pickup order can be completed only after it is marked ready for pickup"), 409
        if order.order_type == "ONLINE" and order.delivery_method == "COURIER" and order.status not in {"DELIVERED", "COMPLETED"}:
            return jsonify(error="A courier order must be marked delivered before completion"), 409
        if order.status in {"PENDING", "CANCELLED"}:
            return jsonify(error="Pay the online order before completing it"), 409
    elif status == "CANCELLED" and order.status in {"COMPLETED", "SHIPPED", "DELIVERED"}:
        return jsonify(error="This order can no longer be cancelled at its current fulfilment stage"), 409
    if status == "CANCELLED" and order.status in {"PAID", "PROCESSING"}:
        for item in OrderItem.query.filter_by(order_id=order.id).all():
            product = db.session.get(Product, item.product_id)
            if product:
                product.stock_qty += item.quantity
                db.session.add(StockMovement(
                    product_id=product.id, user_id=current_user_id(),
                    movement_type="IN", quantity=item.quantity,
                    reference=f"ORD-{order.id}", note="Order cancelled; stock returned",
                ))
        invoice = EInvoice.query.filter_by(order_id=order.id).first()
        if invoice:
            invoice.status = "VOID (sandbox)"
    order.status = status
    record_audit("UPDATE", "orders", order.id, f"Order status changed to {status}")
    if order.customer_id:
        if status == "READY_FOR_PICKUP":
            message, title = f"Order ORD-{order.id} is ready for pickup at the shop.", "Your order is ready for pickup"
        elif status == "SHIPPED":
            message = f"Order ORD-{order.id} has shipped. Tracking: {order.tracking_number}."
            title = "Your order has shipped"
        elif status == "DELIVERED":
            message, title = f"Order ORD-{order.id} is marked delivered.", "Order delivered"
        elif status == "COMPLETED":
            message, title = f"Order ORD-{order.id} is complete.", "Order completed"
        else:
            message, title = f"Order ORD-{order.id} was cancelled by the shop.", "Order cancelled"
        notify_user(order.customer_id, "sales", title, message, entity_type="order", entity_id=order.id, link="/shop/orders")
    db.session.commit()
    return jsonify(to_dict(order))


@bp.get("/order-items")
@jwt_required()
def list_order_items():
    role = get_jwt().get("role")
    query = OrderItem.query.order_by(OrderItem.id)
    if role == "customer":
        query = query.join(SalesOrder, OrderItem.order_id == SalesOrder.id).filter(
            SalesOrder.customer_id == current_user_id()
        )
    elif role not in {"admin", "manager", "staff", "boss"}:
        return jsonify(error="Forbidden"), 403
    return jsonify([to_dict(row) for row in query.limit(2000).all()])


@bp.get("/e-invoices")
@jwt_required()
def list_invoices():
    role = get_jwt().get("role")
    query = EInvoice.query.order_by(EInvoice.id)
    if role == "customer":
        query = query.join(SalesOrder, EInvoice.order_id == SalesOrder.id).filter(
            SalesOrder.customer_id == current_user_id()
        )
    elif role not in {"admin", "manager", "staff", "boss"}:
        return jsonify(error="Forbidden"), 403
    return jsonify([to_dict(row) for row in query.limit(1000).all()])


@bp.post("/e-invoices")
@role_required("manager", "staff")
def create_invoice():
    data = request.get_json(silent=True) or {}
    try:
        order_id = int(data.get("order_id"))
    except (TypeError, ValueError):
        return jsonify(error="order_id is required"), 400
    order = db.session.get(SalesOrder, order_id)
    if not order or order.status in {"PENDING", "CANCELLED"}:
        return jsonify(error="Only paid or completed orders can be invoiced"), 409
    invoice = _invoice_for(order)
    db.session.commit()
    return jsonify(to_dict(invoice)), 201
