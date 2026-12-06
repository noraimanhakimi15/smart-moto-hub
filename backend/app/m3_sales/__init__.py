from decimal import Decimal, InvalidOperation

from flask import Blueprint, current_app, jsonify, request
from flask_jwt_extended import get_jwt, jwt_required

from ..extensions import db
from ..models import EInvoice, OrderItem, Product, SalesOrder, StockMovement, User
from ..utils import current_user_id, record_audit, role_required, to_dict

bp = Blueprint("m3_sales", __name__, url_prefix="/api")


@bp.get("/sales/ping")
def ping():
    return {"module": "m3_sales", "status": "ok"}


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
        normalized[product_id] = normalized.get(product_id, 0) + quantity

    delivery = data.get("delivery_method", "PICKUP")
    if order_type == "ONLINE" and delivery not in {"PICKUP", "COURIER"}:
        return jsonify(error="Choose PICKUP or COURIER delivery"), 400
    shipping = Decimal(str(current_app.config.get("COURIER_FEE", 10) if delivery == "COURIER" else 0))
    payment_method = data.get("payment_method") if order_type == "POS" else "FPX_SANDBOX"

    try:
        subtotal = Decimal("0.00")
        loaded = []
        for product_id, quantity in sorted(normalized.items()):
            product = Product.query.filter_by(id=product_id, is_active=True).with_for_update().first()
            if product is None:
                db.session.rollback()
                return jsonify(error=f"Product {product_id} is unavailable"), 404
            if order_type == "POS" and product.stock_qty < quantity:
                db.session.rollback()
                return jsonify(error=f"Not enough stock for {product.name}"), 409
            subtotal += Decimal(str(product.selling_price)) * quantity
            loaded.append((product, quantity))

        total = subtotal + shipping
        order = SalesOrder(
            customer_id=current_user_id() if order_type == "ONLINE" else None,
            staff_id=current_user_id() if order_type == "POS" else None,
            order_type=order_type,
            status="COMPLETED" if order_type == "POS" else "PENDING",
            payment_method=payment_method,
            total_amount=total,
        )
        db.session.add(order)
        db.session.flush()
        for product, quantity in loaded:
            db.session.add(OrderItem(
                order_id=order.id,
                product_id=product.id,
                quantity=quantity,
                unit_price=product.selling_price,
                unit_cost=product.cost_price,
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


@bp.post("/orders/<int:order_id>/simulate-payment")
@jwt_required()
def simulate_payment(order_id):
    order = db.session.get(SalesOrder, order_id)
    role = get_jwt().get("role")
    if not order:
        return jsonify(error="Order not found"), 404
    if role == "customer" and order.customer_id != current_user_id():
        return jsonify(error="Order not found"), 404
    if role not in {"customer", "admin", "manager", "staff"}:
        return jsonify(error="Forbidden"), 403
    if order.order_type != "ONLINE":
        return jsonify(error="Only pending online orders can be paid"), 409
    # Payment callbacks can be retried if the browser loses the first response.
    # Return success for an already-paid order without deducting stock twice.
    if order.status == "PAID":
        return jsonify({"order": to_dict(order), "payment": "SIMULATED"})
    if order.status != "PENDING":
        return jsonify(error="Only pending online orders can be paid"), 409

    items = OrderItem.query.filter_by(order_id=order.id).all()
    products = []
    for item in items:
        product = Product.query.filter_by(id=item.product_id, is_active=True).with_for_update().first()
        if not product or product.stock_qty < item.quantity:
            db.session.rollback()
            return jsonify(error="One or more products no longer have enough stock"), 409
        products.append((product, item.quantity))
    for product, quantity in products:
        product.stock_qty -= quantity
        db.session.add(StockMovement(
            product_id=product.id, user_id=current_user_id(),
            movement_type="OUT", quantity=quantity,
            reference=f"ORD-{order.id}", note="Simulated FPX sandbox payment",
        ))
    order.status = "PAID"
    _invoice_for(order)
    record_audit("UPDATE", "orders", order.id, "Simulated FPX sandbox payment approved")
    db.session.commit()
    return jsonify({"order": to_dict(order), "payment": "SIMULATED"})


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
    record_audit("UPDATE", "orders", order.id, "Customer cancelled pending checkout")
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
    if status not in {"COMPLETED", "CANCELLED"}:
        return jsonify(error="Only completion or cancellation is supported"), 400
    if order.status == "CANCELLED":
        return jsonify(error="A cancelled order cannot be changed"), 409
    if order.status == "COMPLETED" and status == "COMPLETED":
        return jsonify(to_dict(order))
    if status == "COMPLETED" and order.status == "PENDING":
        return jsonify(error="Pay the online order before completing it"), 409
    if status == "CANCELLED" and order.status in {"COMPLETED", "PAID"}:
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
