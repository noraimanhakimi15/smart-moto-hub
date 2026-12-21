from decimal import Decimal, InvalidOperation
from datetime import datetime, timedelta, timezone
import json
from urllib.parse import urlparse

from sqlalchemy.orm import aliased
from flask import Blueprint, current_app, jsonify, request
from flask_jwt_extended import get_jwt, jwt_required

from ..extensions import db
from ..reporting import sales_rows
from ..photos import store_photo, photo_response
from ..models import ReplacementInspection, EInvoice, LoyaltyTransaction, OrderItem, Product, ReturnRequest, SalesOrder, ServiceBooking, StockMovement, User
from ..utils import current_user_id, notify_roles, notify_user, record_audit, role_required, to_dict

bp = Blueprint("m3_sales", __name__, url_prefix="/api")


bp.add_url_rule("/part-photos/<key>", view_func=photo_response)


@bp.get("/sales/ping")
def ping():
    return {"module": "m3_sales", "status": "ok"}


# Malaysia is UTC+08:00 year-round. Use the standard library fixed offset so
# Windows Python installations do not need an external IANA timezone database.
_SHOP_TZ = timezone(timedelta(hours=8))
_BOOKING_START_HOURS = range(10, 18)


def expire_pending_bookings():
    now = datetime.now(_SHOP_TZ).replace(tzinfo=None)
    expired = ServiceBooking.query.filter(
        ServiceBooking.status == "PENDING", ServiceBooking.requested_at <= now
    ).order_by(ServiceBooking.id).with_for_update().all()
    for booking in expired:
        booking.status = "CANCELLED"
        message = f"BK-{booking.id} expired because the shop did not confirm the requested time."
        if booking.deposit_status == "PAID":
            booking.deposit_status = "REFUND_PENDING"
            message += " Your demo deposit is pending refund."
        elif booking.deposit_status == "DUE":
            booking.deposit_status = "NOT_REQUIRED"
        notify_user(booking.customer_id, "booking", "Booking expired", message, entity_type="booking", entity_id=booking.id, link="/shop/bookings")
    if expired:
        db.session.commit()


@bp.post("/bookings/<int:booking_id>/complete")
@role_required("staff", "manager")
def complete_service(booking_id):
    booking = ServiceBooking.query.filter_by(id=booking_id).with_for_update().first()
    if not booking or booking.staff_id != current_user_id():
        return jsonify(error="Assigned booking not found"), 404
    if booking.service_type == "Trade-in inspection":
        return jsonify(error="Record the inspection outcome at the inspection desk"), 409
    if booking.status == "COMPLETED":
        return jsonify(to_dict(booking))
    if booking.status != "CONFIRMED" or not booking.scheduled_at or booking.scheduled_at > datetime.now(_SHOP_TZ).replace(tzinfo=None):
        return jsonify(error="Complete confirmed work only after the appointment starts"), 409
    booking.status = "COMPLETED"
    record_audit("UPDATE", "service_bookings", booking.id, "Workshop service completed")
    notify_user(booking.customer_id, "booking", "Workshop service complete",
                f"BK-{booking.id}: your {booking.service_type} is complete.",
                entity_type="booking", entity_id=booking.id, link="/shop/bookings")
    db.session.commit()
    return jsonify(to_dict(booking))


@bp.post("/bookings/<int:booking_id>/simulate-refund")
@role_required("manager")
def refund_deposit(booking_id):
    booking = ServiceBooking.query.filter_by(id=booking_id).with_for_update().first()
    if not booking:
        return jsonify(error="Booking not found"), 404
    if booking.deposit_status == "REFUNDED":
        return jsonify(to_dict(booking))
    if booking.status not in ("REJECTED", "CANCELLED") or booking.deposit_status != "REFUND_PENDING":
        return jsonify(error="No deposit refund is pending"), 409
    booking.deposit_status = "REFUNDED"
    record_audit("UPDATE", "service_bookings", booking.id, "Demo deposit refund recorded")
    notify_user(booking.customer_id, "booking", "Deposit refunded",
                f"BK-{booking.id}: the RM {booking.deposit_amount:.2f} deposit refund was simulated.",
                entity_type="booking", entity_id=booking.id, link="/shop/bookings")
    db.session.commit()
    return jsonify(to_dict(booking))


@bp.get("/bookings")
@jwt_required()
def list_bookings():
    expire_pending_bookings()
    role = get_jwt().get("role")
    query = ServiceBooking.query
    if role == "customer":
        query = query.filter_by(customer_id=current_user_id())
    elif role in {"staff", "manager", "admin", "boss"}:
        if role == "staff":
            query = query.filter((ServiceBooking.staff_id == current_user_id()) | (ServiceBooking.status == "PENDING"))
    else:
        return jsonify(error="Forbidden"), 403
    query = query.order_by(ServiceBooking.status.in_(["PENDING", "CONFIRMED"]).desc(),
                           (ServiceBooking.deposit_status == "REFUND_PENDING").desc(), ServiceBooking.scheduled_at.is_(None), ServiceBooking.requested_at.desc())
    return jsonify([to_dict(row) for row in query.limit(1000).all()])


@bp.post("/bookings")
@jwt_required()
def create_booking():
    expire_pending_bookings()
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
        if requested.weekday() == 6 or requested.minute or requested.second or requested.microsecond or requested.hour not in _BOOKING_START_HOURS:
            return jsonify(error="Choose an available Monday–Saturday hourly slot between 10:00 and 17:00"), 400
        bike_year = int(data["bike_year"]) if data.get("bike_year") else None
        order_id = int(data["order_id"]) if data.get("order_id") else None
    except (TypeError, ValueError):
        return jsonify(error="Choose a valid future date and time and bike year"), 400
    order = SalesOrder.query.filter_by(id=order_id).with_for_update().first() if order_id else None
    if order_id and (not order or order.customer_id != current_user_id() or order.status not in {"PAID", "PROCESSING", "READY_FOR_PICKUP", "SHIPPED", "DELIVERED", "COMPLETED"}):
        return jsonify(error="Choose one of your paid orders for complimentary installation"), 400
    inspection = None
    if str(data["service_type"]).strip() == "Trade-in inspection":
        part = str(data.get("part_name") or "").strip()
        if not order or not part or len(part) > 150:
            return jsonify(error="Select your paid replacement order and name the old motorcycle part"), 400
        line = OrderItem.query.filter_by(id=data.get("order_item_id"), order_id=order.id).with_for_update().first()
        if not line or db.session.get(Product, line.product_id).catalog_source == "X-One second-hand":
            return jsonify(error="Choose a new replacement part on that order"), 400
        reserved = ReplacementInspection.query.join(ServiceBooking).filter(
            ReplacementInspection.order_item_id == line.id,
            ServiceBooking.status.notin_(["CANCELLED", "REJECTED"]),
        ).count()
        returns = ReturnRequest.query.filter(
            ReturnRequest.order_item_id == line.id,
            ReturnRequest.status.in_(["REQUESTED", "APPROVED", "REFUNDED"]),
        ).with_for_update().all()
        if reserved + sum(r.quantity for r in returns) >= line.quantity:
            return jsonify(error="All units on this line have an inspection or return already"), 409
        inspection = ReplacementInspection(order_item_id=line.id, part_name=part)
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
    if inspection:
        inspection.booking_id = booking.id
        db.session.add(inspection)
    record_audit("CREATE", "service_bookings", booking.id, "Customer requested a service booking")
    notify_user(booking.customer_id, "booking", "Booking request received", f"Your {booking.service_type} request is waiting for shop review.", entity_type="booking", entity_id=booking.id, link="/shop/bookings")
    notify_roles(("staff", "manager"), "booking", "New service booking", f"{booking.customer_name} requested {booking.service_type} for {booking.bike_model}.", entity_type="booking", entity_id=booking.id, link="/admin/bookings")
    db.session.commit()
    return jsonify(to_dict(booking)), 201


@bp.post("/bookings/<int:booking_id>/simulate-deposit")
@jwt_required()
def simulate_booking_deposit(booking_id):
    expire_pending_bookings()
    booking = ServiceBooking.query.filter_by(id=booking_id, customer_id=current_user_id()).with_for_update().first()
    if not booking or get_jwt().get("role") != "customer":
        return jsonify(error="Booking not found"), 404
    if booking.deposit_amount <= 0:
        return jsonify(error="This booking does not require a deposit"), 409
    if booking.deposit_status == "PAID":
        return jsonify(booking=to_dict(booking), payment="SIMULATED")
    if booking.status != "PENDING":
        return jsonify(error="Only pending bookings can be paid"), 409
    booking.deposit_status = "PAID"
    record_audit("UPDATE", "service_bookings", booking.id, "Simulated RM10 consultation deposit paid")
    notify_user(booking.customer_id, "booking", "Consultation deposit recorded", f"The RM{Decimal(str(booking.deposit_amount)):.2f} demo deposit is recorded for booking BK-{booking.id}.", entity_type="booking", entity_id=booking.id, link="/shop/bookings")
    notify_roles(("staff", "manager"), "booking", "Deposit received", f"Booking BK-{booking.id} has its consultation deposit recorded.", entity_type="booking", entity_id=booking.id, link="/admin/bookings")
    db.session.commit()
    return jsonify(booking=to_dict(booking), payment="SIMULATED")


@bp.put("/bookings/<int:booking_id>/decision")
@role_required("manager", "staff")
def decide_booking(booking_id):
    expire_pending_bookings()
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
        elif booking.deposit_status == "DUE":
            booking.deposit_status = "NOT_REQUIRED"
    elif decision == "CONFIRMED":
        if booking.service_type == "Trade-in inspection" and get_jwt().get("role") != "staff":
            return jsonify(error="A staff inspector must claim this appointment"), 403
        if booking.deposit_amount > 0 and booking.deposit_status != "PAID":
            return jsonify(error="The customer must pay the RM10 consultation deposit before confirmation"), 409
        try:
            duration = int(data.get("duration_minutes"))
            scheduled = datetime.fromisoformat(str(data.get("scheduled_at") or booking.requested_at.isoformat()))
            if scheduled.tzinfo:
                scheduled = scheduled.astimezone(_SHOP_TZ).replace(tzinfo=None)
            now = datetime.now(_SHOP_TZ).replace(tzinfo=None)
            if duration < 15 or duration > 480 or scheduled <= now or scheduled.date() > (now + timedelta(days=90)).date():
                raise ValueError
            if scheduled.weekday() == 6 or scheduled.minute or scheduled.second or scheduled.microsecond or scheduled.hour not in _BOOKING_START_HOURS:
                raise ValueError
            if scheduled + timedelta(minutes=duration) > scheduled.replace(hour=18, minute=0, second=0, microsecond=0):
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


def _record_invoice_request(order, buyer):
    total = Decimal(str(order.total_amount))
    invoice = EInvoice(
        order_id=order.id,
        invoice_no=f"INV-{order.created_at.year if order.created_at else 2026}-{order.id:06d}",
        buyer_name=buyer["name"].strip(),
        buyer_tin=buyer["tin"].strip(),
        total_excl_tax=total,
        tax_amount=Decimal("0.00"),
        total_incl_tax=total,
        status="REQUESTED" if order.status == "PENDING" else "ISSUED (sandbox)",
    )
    db.session.add(invoice)
    return invoice


def expire_unpaid_orders():
    cutoff = datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(minutes=3)
    orders = SalesOrder.query.filter(SalesOrder.order_type == "ONLINE", SalesOrder.status == "PENDING",
                                     SalesOrder.created_at <= cutoff).with_for_update().all()
    for order in orders:
        order.status = "CANCELLED"
        notify_user(order.customer_id, "sales", "Payment window expired",
                    f"ORD-{order.id} was cancelled after three minutes without payment. No payment was taken.",
                    entity_type="order", entity_id=order.id, link="/shop/orders")
        EInvoice.query.filter_by(order_id=order.id).update({"status": "VOID (sandbox)"})
    if orders:
        db.session.commit()


@bp.get("/orders")
@jwt_required()
def list_orders():
    expire_unpaid_orders()
    role = get_jwt().get("role")
    query = SalesOrder.query.order_by(SalesOrder.id.desc())
    if role == "customer":
        query = query.filter_by(customer_id=current_user_id())
    elif role == "staff":
        query = query.filter((SalesOrder.order_type == "ONLINE") | (SalesOrder.staff_id == current_user_id()))
    elif role not in {"admin", "manager", "staff", "boss"}:
        return jsonify(error="Forbidden"), 403
    return jsonify(sales_rows(query.limit(1000).all()))


@bp.get("/sales-report/data")
@role_required("manager", "staff", "boss")
def sales_report_data():
    expire_unpaid_orders()
    role = get_jwt().get("role")
    query = SalesOrder.query
    selected_staff = request.args.get("staff_id", type=int)
    if role == "staff":
        query = query.filter(SalesOrder.staff_id == current_user_id(), SalesOrder.order_type == "POS")
    elif selected_staff:
        query = query.filter(SalesOrder.staff_id == selected_staff)
    if request.args.get("channel") in {"POS", "ONLINE"}:
        query = query.filter(SalesOrder.order_type == request.args["channel"])
    if request.args.get("status"):
        query = query.filter(SalesOrder.status == request.args["status"])
    # The date picker shows Malaysian calendar days. Orders store UTC.
    try:
        start, end = [datetime.strptime(request.args[key], "%Y-%m-%d") if request.args.get(key) else None
                      for key in ("date_from", "date_to")]
        if start and end and start > end:
            return jsonify(error="Start date must be on or before the end date"), 400
        if start:
            query = query.filter(SalesOrder.created_at >= start - timedelta(hours=8))
        if end:
            query = query.filter(SalesOrder.created_at < end + timedelta(hours=16))
    except (ValueError, OverflowError):
        return jsonify(error="Choose valid report dates"), 400
    orders = query.order_by(SalesOrder.created_at.desc()).all()
    ids = [row.id for row in orders]
    items = OrderItem.query.filter(OrderItem.order_id.in_(ids)).all() if ids else []
    products = Product.query.filter(Product.id.in_({row.product_id for row in items})).all() if items else []
    staff = User.query.join(User.role).filter_by(name="staff").order_by(User.full_name).all()
    return jsonify(orders=sales_rows(orders), items=[to_dict(row) for row in items], products=[{"id": row.id, "name": row.name} for row in products], staff=[{"id": row.id, "full_name": row.full_name} for row in staff])


def wallet_balance(user_id, lock=False):
    if lock:
        User.query.filter_by(id=user_id).with_for_update().one()
        entries = LoyaltyTransaction.query.with_entities(LoyaltyTransaction.points).filter_by(user_id=user_id).with_for_update()
        return sum(points for (points,) in entries)
    return db.session.query(db.func.sum(LoyaltyTransaction.points)).filter_by(user_id=user_id).scalar() or 0


def wallet_entry(order, points, reason, reference):
    if points:
        db.session.add(LoyaltyTransaction(user_id=order.customer_id, points=points, reason=reason, reference=reference))


@bp.post("/orders")
@jwt_required()
def create_order():
    data = request.get_json(silent=True) or {}
    role = get_jwt().get("role")
    buyer = data.get("invoice_request")
    if buyer is not None:
        if not isinstance(buyer, dict) or any(
            not isinstance(buyer.get(key), str) or not 1 <= len(buyer[key].strip()) <= limit
            for key, limit in (("name", 120), ("tin", 30))
        ):
            return jsonify(error="Enter a buyer name and TIN to request a demo e-invoice"), 400
    order_type = data.get("order_type")
    if order_type not in {"POS", "ONLINE"}:
        return jsonify(error="order_type must be POS or ONLINE"), 400
    if order_type == "POS" and role != "staff":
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
            quantity = item.get("quantity")
            if type(quantity) is not int:
                raise ValueError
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
    if order_type == "POS":
        delivery = "PICKUP"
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
        if any(amount > 100 for amount in product_quantities.values()):
            return jsonify(error="Limit each product to 100 units per order"), 400
        checked_products = {}
        for product_id in sorted(product_quantities):
            product = Product.query.filter_by(id=product_id, is_active=True).with_for_update().first()
            if product is None:
                db.session.rollback()
                return jsonify(error=f"Product {product_id} is unavailable"), 404
            if product.stock_qty < product_quantities[product_id]:
                db.session.rollback()
                return jsonify(error=f"Not enough stock for {product.name}"), 409
            checked_products[product_id] = product

        for (product_id, _), (quantity, options) in sorted(normalized.items()):
            product = checked_products[product_id]
            available_options = product.variant_options or {}
            if set(options) != set(available_options) or any(key not in available_options or value not in available_options[key] for key, value in options.items()):
                db.session.rollback()
                return jsonify(error=f"Choose valid options for {product.name}"), 400
            unit_price = Decimal(str(product.current_price))
            subtotal += unit_price * quantity
            loaded.append((product, quantity, options, unit_price))

        redeem = data.get("redeemed_points", 0)
        if type(redeem) is not int or redeem < 0 or redeem > subtotal * 100 or (redeem and order_type != "ONLINE"):
            return jsonify(error="Choose whole points within the merchandise total"), 400
        if redeem and redeem > wallet_balance(current_user_id()):
            return jsonify(error="Insufficient points. Review your cart."), 409
        total = subtotal - Decimal(redeem) / 100 + shipping
        if "expected_total_sen" in data and data["expected_total_sen"] != int(total * 100):
            return jsonify(error="The price or delivery fee has changed. Refresh the catalogue and review your cart."), 409
        order = SalesOrder(
            customer_id=current_user_id() if order_type == "ONLINE" else None,
            staff_id=current_user_id() if order_type == "POS" else None,
            order_type=order_type,
            created_at=datetime.now(timezone.utc).replace(tzinfo=None),
            status="COMPLETED" if order_type == "POS" else "PENDING",
            payment_method="POINTS" if redeem and total == 0 else payment_method,
            delivery_method=delivery if order_type == "ONLINE" else "PICKUP",
            shipping_address=shipping_address if delivery == "COURIER" else None,
            shipping_phone=shipping_phone if delivery == "COURIER" else None,
            total_amount=total, redeemed_points=redeem,
        )
        db.session.add(order)
        db.session.flush()
        for product, quantity, options, unit_price in loaded:
            db.session.add(OrderItem(
                order_id=order.id,
                product_id=product.id,
                quantity=quantity,
                unit_price=unit_price,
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
        if buyer is not None:
            _record_invoice_request(order, buyer)
        record_audit("CREATE", "orders", order.id, f"Created {order_type} order")
        db.session.commit()
        return jsonify(to_dict(order)), 201
    except (InvalidOperation, ValueError):
        db.session.rollback()
        return jsonify(error="The order contains an invalid amount"), 400


@bp.post("/orders/<int:order_id>/simulate-payment")
@jwt_required()
def simulate_payment(order_id):
    expire_unpaid_orders()
    order = SalesOrder.query.filter_by(id=order_id).with_for_update().first()
    role = get_jwt().get("role")
    if not order:
        return jsonify(error="Order not found"), 404
    if role == "customer" and order.customer_id != current_user_id():
        return jsonify(error="Order not found"), 404
    if role != "customer":
        return jsonify(error="Forbidden"), 403
    if order.order_type != "ONLINE":
        return jsonify(error="Only pending online orders can be paid"), 409
    # Payment callbacks can be retried if the browser loses the first response.
    # Return success for an already-paid order without deducting stock twice.
    if order.status in {"PAID", "PROCESSING", "READY_FOR_PICKUP", "SHIPPED", "DELIVERED", "COMPLETED"}:
        return jsonify({"order": to_dict(order), "payment": "SIMULATED"})
    if order.status != "PENDING":
        return jsonify(error="Only pending online orders can be paid"), 409

    items = OrderItem.query.filter_by(order_id=order.id).all()
    if order.redeemed_points:
        if wallet_balance(order.customer_id, lock=True) < order.redeemed_points:
            return jsonify(error="Insufficient points. Return to your cart and adjust the discount."), 409
        wallet_entry(order, -order.redeemed_points, "Checkout discount", f"REDEEM-{order.id}")
    quantities = {}
    for item in items:
        quantities[item.product_id] = quantities.get(item.product_id, 0) + item.quantity
    products = []
    for product_id, quantity in sorted(quantities.items()):
        product = Product.query.filter_by(id=product_id, is_active=True).with_for_update().first()
        if not product or product.stock_qty < quantity:
            db.session.rollback()
            return jsonify(error="One or more products no longer have enough stock"), 409
        products.append((product, quantity))
    for product, quantity in products:
        product.stock_qty -= quantity
        db.session.add(StockMovement(
            product_id=product.id, user_id=current_user_id(),
            movement_type="OUT", quantity=quantity,
            reference=f"ORD-{order.id}", note="Simulated FPX sandbox payment",
        ))
    order.status = "PROCESSING"
    if order.customer_id:
        eligible = sum((Decimal(str(item.unit_price)) * item.quantity for item in items), Decimal("0"))
        points = int(eligible - Decimal(order.redeemed_points) / 100)
        if points and not LoyaltyTransaction.query.filter_by(reference=f"ORDER-{order.id}").first():
            db.session.add(LoyaltyTransaction(user_id=order.customer_id, points=points, reason="Online order paid", reference=f"ORDER-{order.id}"))
            notify_user(order.customer_id, "points", "Loyalty points earned", f"You earned {points} points for order ORD-{order.id}.", entity_type="order", entity_id=order.id, link="/shop/account")
    invoice = EInvoice.query.filter_by(order_id=order.id, status="REQUESTED").first()
    if invoice:
        invoice.status = "ISSUED (sandbox)"
        invoice.issued_at = datetime.now(timezone.utc).replace(tzinfo=None)
    record_audit("UPDATE", "orders", order.id, "Simulated FPX sandbox payment approved")
    notify_user(order.customer_id, "sales", "Payment complete · order processing", f"Order ORD-{order.id} is paid and waiting for the shop to prepare it.", entity_type="order", entity_id=order.id, link="/shop/orders")
    notify_roles(("staff", "manager"), "sales", "Paid web order needs packing", f"ORD-{order.id} is paid and ready to prepare for {order.delivery_method.lower()}.", entity_type="order", entity_id=order.id, link="/admin/orders")
    notify_roles("boss", "sales", "Online sale recorded", f"ORD-{order.id} recorded a simulated sale of RM{Decimal(str(order.total_amount)):.2f}.", entity_type="order", entity_id=order.id, link="/admin/sales-report")
    db.session.commit()
    return jsonify({"order": to_dict(order), "payment": "SIMULATED"})


@bp.post("/orders/<int:order_id>/cancel")
@jwt_required()
def cancel_customer_pending_order(order_id):
    order = SalesOrder.query.filter_by(id=order_id).with_for_update().first()
    if not order or order.customer_id != current_user_id():
        return jsonify(error="Order not found"), 404
    if get_jwt().get("role") != "customer":
        return jsonify(error="Only the customer can cancel this pending checkout"), 403
    if order.order_type != "ONLINE" or order.status != "PENDING":
        return jsonify(error="Only a pending online checkout can be cancelled"), 409
    order.status = "CANCELLED"
    EInvoice.query.filter_by(order_id=order.id, status="REQUESTED").update({"status": "VOID (sandbox)"})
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
    cutoff = order.delivered_at or (order.created_at + timedelta(hours=8))
    now = datetime.now(_SHOP_TZ).replace(tzinfo=None)
    if cutoff and cutoff < now - timedelta(days=7):
        return jsonify(error="Demo return requests must be submitted within 7 days of delivery or completion"), 409
    data = request.get_json(silent=True) or {}
    try:
        order_item_id = int(data.get("order_item_id"))
        quantity = data.get("quantity")
        if type(quantity) is not int:
            raise ValueError
    except (TypeError, ValueError):
        return jsonify(error="Choose an order item and a valid quantity"), 400
    reason = str(data.get("reason") or "").strip()
    description = str(data.get("description") or "").strip()
    evidence_url = str(data.get("evidence_url") or "").strip()
    allowed_reasons = {"Wrong item or variation", "Damaged or defective", "Missing item or parts", "No longer needed", "Other"}
    if reason not in allowed_reasons or not description or len(description) > 1000 or len(evidence_url) > 500:
        return jsonify(error="Choose a reason and describe the issue (up to 1,000 characters)"), 400
    if evidence_url:
        try:
            parsed_url = urlparse(evidence_url)
            if parsed_url.scheme not in {"http", "https"} or not parsed_url.hostname or parsed_url.username is not None:
                raise ValueError
        except ValueError:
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
        face = item.unit_price * row.quantity
        order = SalesOrder.query.filter_by(id=row.order_id).with_for_update().one()
        discount_cents = 0
        if order.redeemed_points:
            lines = OrderItem.query.filter_by(order_id=order.id).all()
            prices = {line.id: line.unit_price for line in lines}
            subtotal = sum(line.unit_price * line.quantity for line in lines)
            prior = ReturnRequest.query.filter(ReturnRequest.order_id == order.id, ReturnRequest.id != row.id,
                ReturnRequest.status.in_(["APPROVED", "REFUNDED"])).with_for_update().all()
            prior_face = sum(prices[r.order_item_id] * r.quantity for r in prior)
            discount_cents = int((prior_face + face) * order.redeemed_points / subtotal) - int(prior_face * order.redeemed_points / subtotal)
        row.refund_amount = face - Decimal(discount_cents) / 100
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
    order = SalesOrder.query.filter_by(id=row.order_id).with_for_update().one()
    User.query.filter_by(id=row.customer_id).with_for_update().one()
    item = db.session.get(OrderItem, row.order_item_id)
    restored = int((item.unit_price * row.quantity - row.refund_amount) * 100)
    wallet_entry(order, restored, "Discount returned on refund", f"REFUND-REDEEM-{row.id}")
    earned = LoyaltyTransaction.query.filter_by(reference=f"ORDER-{order.id}").first()
    if earned:
        prior_cash = sum(r.refund_amount for r in ReturnRequest.query.filter_by(order_id=order.id, status="REFUNDED").with_for_update())
        merchandise = sum(i.unit_price*i.quantity for i in OrderItem.query.filter_by(order_id=order.id)) - Decimal(order.redeemed_points)/100
        reversal = int(max(0, merchandise - prior_cash)) - int(max(0, merchandise - prior_cash - row.refund_amount))
        wallet_entry(order, -reversal, "Purchase points reversed on refund", f"REFUND-EARN-{row.id}")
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
    order = SalesOrder.query.filter_by(id=order_id).with_for_update().first()
    if not order:
        return jsonify(error="Order not found"), 404
    data = request.get_json(silent=True) or {}
    if order.order_type == "POS":
        return jsonify(error="Use the manager void action to correct a POS sale"), 409
    status = data.get("status")
    if status not in {"READY_FOR_PICKUP", "SHIPPED", "DELIVERED", "COMPLETED", "CANCELLED"}:
        return jsonify(error="Choose a valid fulfilment status"), 400
    if order.status == "CANCELLED":
        return jsonify(error="A cancelled order cannot be changed"), 409
    if order.status == status:
        return jsonify(to_dict(order))
    if status == "READY_FOR_PICKUP":
        if order.order_type != "ONLINE" or order.delivery_method != "PICKUP" or order.status not in {"PAID", "PROCESSING"}:
            return jsonify(error="Only a processing shop-pickup order can be marked ready for pickup"), 409
    elif status == "SHIPPED":
        tracking_number = str(data.get("tracking_number") or "").strip()
        if order.order_type != "ONLINE" or order.delivery_method != "COURIER" or order.status not in {"PAID", "PROCESSING"}:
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
        if order.delivery_method == "PICKUP":
            # Use the same local handover timestamp as a courier delivery.
            order.delivered_at = datetime.now(_SHOP_TZ).replace(tzinfo=None)
        if order.status in {"PENDING", "CANCELLED"}:
            return jsonify(error="Pay the online order before completing it"), 409
    elif status == "CANCELLED" and order.status in {"COMPLETED", "SHIPPED", "DELIVERED"}:
        return jsonify(error="This order can no longer be cancelled at its current fulfilment stage"), 409
    if status == "CANCELLED" and order.status in {"PAID", "PROCESSING", "READY_FOR_PICKUP"}:
        bookings = ServiceBooking.query.filter_by(order_id=order.id).with_for_update().all()
        if any(b.status == "COMPLETED" for b in bookings):
            return jsonify(error="This order has completed workshop work. Review it with the manager."), 409
        for booking in bookings:
            if booking.status in ("PENDING", "CONFIRMED"):
                booking.status = "CANCELLED"
                record_audit("UPDATE", "service_bookings", booking.id, "Linked order cancelled")
                for uid, link in [(booking.customer_id, "/shop/bookings"), (booking.staff_id, "/admin/bookings")]:
                    if uid:
                        notify_user(uid, "booking", "Booking cancelled", f"BK-{booking.id} was cancelled with ORD-{order.id}.",
                                    entity_type="booking", entity_id=booking.id, link=link)
        if order.customer_id:
            User.query.filter_by(id=order.customer_id).with_for_update().one()
            earned = LoyaltyTransaction.query.filter_by(reference=f"ORDER-{order.id}").first()
            wallet_entry(order, order.redeemed_points, "Discount returned on cancellation", f"CANCEL-REDEEM-{order.id}")
            wallet_entry(order, -earned.points if earned else 0, "Purchase points reversed", f"CANCEL-EARN-{order.id}")
        for item in OrderItem.query.filter_by(order_id=order.id).all():
            product = Product.query.filter_by(id=item.product_id).with_for_update().first()
            if product:
                product.stock_qty += item.quantity
                db.session.add(StockMovement(
                    product_id=product.id, user_id=current_user_id(),
                    movement_type="IN", quantity=item.quantity,
                    reference=f"ORD-{order.id}", note="Order cancelled; stock returned",
                ))
    if status == "CANCELLED":
        EInvoice.query.filter_by(order_id=order.id).update({"status": "VOID (sandbox)"})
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
        elif status == "COMPLETED" and order.delivery_method == "PICKUP":
            message, title = f"Pickup of order ORD-{order.id} was confirmed at the shop.", "Order collected"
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
    query = OrderItem.query.order_by(OrderItem.id.desc())
    if role == "customer":
        query = query.join(SalesOrder, OrderItem.order_id == SalesOrder.id).filter(
            SalesOrder.customer_id == current_user_id()
        )
    elif role == "staff":
        query = query.join(SalesOrder, OrderItem.order_id == SalesOrder.id).filter((SalesOrder.order_type == "ONLINE") | (SalesOrder.staff_id == current_user_id()))
    elif role not in {"admin", "manager", "staff", "boss"}:
        return jsonify(error="Forbidden"), 403
    return jsonify([to_dict(row) for row in query.limit(2000).all()])


@bp.get("/e-invoices")
@jwt_required()
def list_invoices():
    expire_unpaid_orders()
    role = get_jwt().get("role")
    query = EInvoice.query.filter(EInvoice.status != "REQUESTED").order_by(EInvoice.id.desc())
    if role == "customer":
        query = query.join(SalesOrder, EInvoice.order_id == SalesOrder.id).filter(
            SalesOrder.customer_id == current_user_id()
        )
    elif role == "staff":
        query = query.join(SalesOrder, EInvoice.order_id == SalesOrder.id).filter((SalesOrder.order_type == "ONLINE") | (SalesOrder.staff_id == current_user_id()))
    elif role not in {"admin", "manager", "staff", "boss"}:
        return jsonify(error="Forbidden"), 403
    return jsonify([to_dict(row) for row in query.limit(1000).all()])


@bp.get("/receipts/<int:order_id>")
@role_required("customer", "staff", "manager", "boss")
def receipt(order_id):
    order = db.session.get(SalesOrder, order_id)
    role = get_jwt().get("role")
    if not order or (role == "customer" and order.customer_id != current_user_id()):
        return jsonify(error="Receipt not found"), 404
    if role == "staff" and order.order_type == "POS" and order.staff_id != current_user_id():
        return jsonify(error="Receipt not found"), 404
    if order.status in {"PENDING", "CANCELLED"}:
        return jsonify(error="No paid receipt is available for this order"), 404
    items = OrderItem.query.filter_by(order_id=order.id).order_by(OrderItem.id).all()
    names = dict(db.session.query(Product.id, Product.name).filter(Product.id.in_([item.product_id for item in items])).all())
    return jsonify(
        receipt_no=f"R-{order.id:06d}", order_id=order.id, order_date=order.created_at.isoformat(sep=" "),
        payment_method=order.payment_method, total=float(order.total_amount), redeemed_points=order.redeemed_points,
        items=[{"name": names.get(item.product_id, "Motorcycle part"), "options": item.selected_options,
                "quantity": item.quantity, "unit_price": float(item.unit_price)} for item in items],
    )

@bp.get("/replacement-inspections")
@role_required("customer", "staff", "manager")
def replacement_inspections():
    expire_pending_bookings()
    listing = aliased(Product)
    query = db.session.query(ReplacementInspection, ServiceBooking, Product.name, listing.selling_price).select_from(ReplacementInspection).join(
        ServiceBooking, ServiceBooking.id == ReplacementInspection.booking_id
    ).join(OrderItem, OrderItem.id == ReplacementInspection.order_item_id).join(Product, Product.id == OrderItem.product_id).outerjoin(listing, listing.id == ReplacementInspection.listing_id)
    role = get_jwt()["role"]
    if role == "customer":
        query = query.filter(ServiceBooking.customer_id == current_user_id())
    elif role == "staff":
        query = query.filter(ServiceBooking.staff_id == current_user_id())
    return jsonify([dict(to_dict(row), booking_status=b.status, bike=b.bike_model, customer=b.customer_name,
                         scheduled_at=str(b.scheduled_at or b.requested_at), replacement=name, resale_price=float(price) if price is not None else None)
                    for row, b, name, price in query.order_by(ServiceBooking.requested_at.desc())])


@bp.post("/replacement-inspections/<int:booking_id>/decision")
@role_required("staff")
def inspect_replacement(booking_id):
    # Lock the order first, matching the cancellation path.
    order_id = db.session.query(ServiceBooking.order_id).filter_by(id=booking_id, staff_id=current_user_id()).scalar()
    if not order_id:
        return jsonify(error="Assigned inspection not found"), 404
    order = SalesOrder.query.filter_by(id=order_id).with_for_update().first()
    b = ServiceBooking.query.filter_by(id=booking_id, staff_id=current_user_id()).with_for_update().first()
    row = ReplacementInspection.query.filter_by(booking_id=booking_id).with_for_update().first()
    if not b or not row:
        return jsonify(error="Assigned inspection not found"), 404
    if row.outcome:
        return jsonify(error="This inspection has already been recorded"), 409
    if not order or order.status in ("PENDING", "CANCELLED") or b.status != "CONFIRMED":
        return jsonify(error="A paid replacement order and a confirmed appointment are required"), 409
    data = request.get_json(silent=True) or {}
    outcome = data.get("outcome")
    notes = str(data.get("notes") or "").strip()
    if outcome not in ("RESALE", "UNUSABLE", "REJECTED") or not 1 <= len(notes) <= 1000:
        return jsonify(error="Choose an outcome and describe the inspected condition"), 400
    points = 0
    if outcome != "REJECTED":
        line = OrderItem.query.filter_by(id=row.order_item_id).with_for_update().one()
        returned = ReturnRequest.query.filter(
            ReturnRequest.order_item_id == line.id,
            ReturnRequest.status.in_(["REQUESTED", "APPROVED", "REFUNDED"]),
        ).with_for_update().all()
        accepted = ReplacementInspection.query.filter_by(order_item_id=line.id).filter(
            ReplacementInspection.outcome.in_(["RESALE", "UNUSABLE"])
        ).count()
        if accepted + sum(request.quantity for request in returned) >= line.quantity:
            return jsonify(error="Resolve the replacement return before awarding trade-in points"), 409
        points = data.get("points")
        if type(points) is not int or not 1 <= points <= 100000:
            return jsonify(error="Enter 1 to 100000 whole points for an accepted part"), 400
    if outcome == "RESALE":
        try:
            price = Decimal(str(data.get("price")))
            if not price.is_finite() or not 0 < price < 100000000 or price != price.quantize(Decimal(".01")):
                raise ValueError
        except (InvalidOperation, ValueError):
            return jsonify(error="Enter a positive resale price in RM, to two decimal places"), 400
        title = data.get("listing_name", row.part_name)
        photo = data.get("image_url", "")
        if not isinstance(title, str) or not 1 <= len(title.strip()) <= 150:
            return jsonify(error="Enter a listing title up to 150 characters"), 400
        if not isinstance(photo, str) or len(photo) > 255:
            return jsonify(error="Enter a photo URL up to 255 characters"), 400
        photo = photo.strip()
        if photo:
            try:
                url = urlparse(photo)
                if url.scheme != "https" or not url.hostname or url.username is not None or any(ch.isspace() for ch in photo):
                    raise ValueError
            except ValueError:
                return jsonify(error="Use an HTTPS photo link without login details"), 400
        if data.get("photo_data"):
            try:
                photo = store_photo(data["photo_data"])
            except ValueError as exc:
                return jsonify(error=str(exc)), 400
        product = Product(sku=f"USED-BK-{b.id}", name=title.strip(), image_url=photo or None,
                          description=f"Workshop inspection: {notes}",
                          category_id=db.session.get(Product, line.product_id).category_id, selling_price=price,
                          stock_qty=1, reorder_level=0, catalog_source="X-One second-hand")
        db.session.add(product)
        db.session.flush()
        row.listing_id = product.id
        db.session.add(StockMovement(product_id=product.id, movement_type="IN", quantity=1,
                                    reference=f"BK-{b.id}", user_id=current_user_id(), note="Accepted trade-in"))
    if points:
        db.session.add(LoyaltyTransaction(user_id=b.customer_id, points=points, reason="Replacement part trade-in",
                                          reference=f"TRADE-BK-{b.id}"))
    row.outcome, row.notes, row.points = outcome, notes, points
    b.status = "COMPLETED"
    notify_user(b.customer_id, "booking", "Trade-in inspection complete", f"{row.part_name}: {outcome.lower()}. {points} points awarded.",
                entity_type="booking", entity_id=b.id, link="/shop/bookings")
    record_audit("UPDATE", "replacement_inspections", b.id, f"{outcome}: {points} points")
    db.session.commit()
    return jsonify(to_dict(row))
from . import staff_performance  # noqa: E402,F401  staff work report routes
