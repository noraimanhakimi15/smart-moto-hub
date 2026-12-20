from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal, InvalidOperation
from calendar import monthrange

from flask import Blueprint, jsonify, request

from ..extensions import db
from ..reporting import net_revenue, refund_totals
from ..models import MonthlySalesTarget, BatchOrder, ChatLog, EmissionFactor, OrderItem, Product, SalesOrder, Supplier, TradeIn, ServiceBooking, ReturnRequest
from ..utils import current_user_id, record_audit, register_crud, role_required, to_dict

bp = Blueprint("m5_analytics", __name__, url_prefix="/api")


@bp.get("/analytics/ping")
def ping():
    return {"module": "m5_analytics", "status": "ok"}


register_crud(bp, TradeIn, "/trade-ins", create_roles=("staff",), read_roles=("manager", "staff", "boss"), write_roles=("manager", "staff"), delete_roles=("manager",))
register_crud(bp, EmissionFactor, "/emission-factors", read_roles=("manager", "boss"), write_roles=("manager",), delete_roles=("manager",))


@bp.get("/batch-orders")
@role_required("manager", "boss")
def list_batches():
    rows = BatchOrder.query.order_by(BatchOrder.id).limit(1000).all()
    return jsonify([to_dict(row) for row in rows])


@bp.post("/batch-orders/suggest")
@role_required("manager")
def suggest_batches():
    low_stock = Product.query.filter(
        Product.is_active.is_(True),
        Product.supplier_id.isnot(None),
        Product.stock_qty <= Product.reorder_level,
    ).order_by(Product.supplier_id, Product.id).all()
    grouped = defaultdict(list)
    for product in low_stock:
        grouped[product.supplier_id].append(product)

    created = []
    try:
        for supplier_id, products in grouped.items():
            existing = BatchOrder.query.filter_by(supplier_id=supplier_id, status="SUGGESTED").first()
            if existing:
                continue
            product_ids = [product.id for product in products]
            batch = BatchOrder(
                supplier_id=supplier_id,
                product_ids=product_ids,
                separate_trips=len(products),
                batched_trips=1,
                status="SUGGESTED",
            )
            db.session.add(batch)
            db.session.flush()
            record_audit("CREATE", "batch_orders", batch.id, f"Suggested batch for supplier #{supplier_id}")
            created.append(batch)
        db.session.commit()
    except Exception:
        db.session.rollback()
        raise
    return jsonify([to_dict(row) for row in created]), 201


@bp.get("/analytics/summary")
@role_required("manager", "boss")
def analytics_summary():
    recognized_statuses = ["PAID", "PROCESSING", "READY_FOR_PICKUP", "SHIPPED", "DELIVERED", "COMPLETED"]
    orders = SalesOrder.query.filter(
        SalesOrder.status.in_(recognized_statuses)
    ).order_by(SalesOrder.created_at).all()
    items = OrderItem.query.join(SalesOrder).filter(
        SalesOrder.status.in_(recognized_statuses)
    ).all()
    revenue_by_month = defaultdict(Decimal)
    refunds = refund_totals([order.id for order in orders])
    for order in orders:
        revenue_by_month[(order.created_at + timedelta(hours=8)).strftime("%Y-%m")] += order.total_amount - refunds.get(order.id, 0)
    months = sorted(revenue_by_month)
    history = [{"month": month, "revenue": float(revenue_by_month[month])} for month in months]
    recent = [entry["revenue"] for entry in history[-3:]]
    forecast = round(sum(recent) / len(recent), 2) if recent else 0
    revenue_change = None
    if len(history) >= 2 and history[-2]["revenue"]:
        revenue_change = round((history[-1]["revenue"] - history[-2]["revenue"]) / history[-2]["revenue"] * 100, 1)
    cost = sum((Decimal(str(item.unit_cost)) * item.quantity for item in items), Decimal("0"))
    revenue = sum(revenue_by_month.values(), Decimal("0"))
    approved = BatchOrder.query.filter_by(status="APPROVED").all()
    trip_factor = EmissionFactor.query.filter_by(id=1).first()
    trips_saved = sum(max(0, row.separate_trips - row.batched_trips) for row in approved)
    if revenue_change is None:
        insight = f"Recorded sales revenue is RM{float(revenue):,.2f}. Add another month of sales to compare the trend."
    else:
        direction = "increased" if revenue_change >= 0 else "decreased"
        insight = f"Revenue {direction} {abs(revenue_change):.1f}% in the latest recorded month. The recent-month moving-average forecast is RM{forecast:,.2f}."
    return jsonify({
        "revenue": float(revenue),
        "cost_of_goods": float(cost),
        "gross_margin": float(revenue - cost),
        "revenue_by_month": history,
        "revenue_change_pct": revenue_change,
        "moving_average_forecast": forecast,
        "insight_text": insight,
        "low_stock_count": Product.query.filter(
            Product.is_active.is_(True), Product.stock_qty <= Product.reorder_level
        ).count(),
        "approved_batches": len(approved),
        "trips_saved": trips_saved,
        "delivery_co2e_saved_kg": round(trips_saved * float(trip_factor.value), 2) if trip_factor else 0,
        "recycled_metal_kg": float(sum((Decimal(str(row.weight_kg)) for row in TradeIn.query.filter_by(status="RECYCLED").all()), Decimal("0"))),
    })


@bp.get("/dashboard/summary")
@role_required("manager", "staff", "boss")
def dashboard_summary():
    from ..m3_sales import expire_pending_bookings
    expire_pending_bookings()
    from flask_jwt_extended import get_jwt
    role = get_jwt().get("role")
    start_of_month = datetime.now(SHOP_ZONE).replace(day=1, hour=0, minute=0, second=0, microsecond=0).astimezone(timezone.utc).replace(tzinfo=None)
    recent_query = SalesOrder.query
    month_query = SalesOrder.query
    if role == "staff":
        recent_query = recent_query.filter(SalesOrder.staff_id == current_user_id(), SalesOrder.order_type == "POS")
        month_query = month_query.filter(SalesOrder.staff_id == current_user_id(), SalesOrder.order_type == "POS")
    orders = recent_query.order_by(SalesOrder.id.desc()).limit(5).all()
    month_orders = month_query.filter(
        SalesOrder.created_at >= start_of_month,
        SalesOrder.status.in_(["PAID", "PROCESSING", "READY_FOR_PICKUP", "SHIPPED", "DELIVERED", "COMPLETED"]),
    )
    revenue = net_revenue(month_orders)
    low_stock = Product.query.filter(
        Product.is_active.is_(True), Product.stock_qty <= Product.reorder_level
    ).count()
    approved = BatchOrder.query.filter_by(status="APPROVED").all()
    week_start = datetime.now() - timedelta(days=7)
    return jsonify({
        "recent_orders": [to_dict(order) for order in reversed(orders)],
        "month_revenue": float(revenue),
        "month_order_count": month_orders.count(),
        "low_stock_count": low_stock,
        "chat_count_week": ChatLog.query.filter(ChatLog.created_at >= week_start).count(),
        "trips_saved": sum(max(0, batch.separate_trips - batch.batched_trips) for batch in approved),
    })


@bp.put("/batch-orders/<int:batch_id>")
@role_required("manager")
def update_batch(batch_id):
    batch = db.session.get(BatchOrder, batch_id)
    if not batch:
        return jsonify(error="Batch order not found"), 404
    data = request.get_json(silent=True) or {}
    status = data.get("status")
    if status not in {"APPROVED", "REJECTED"}:
        return jsonify(error="Choose APPROVED or REJECTED"), 400
    if batch.status != "SUGGESTED":
        return jsonify(error="This batch has already been reviewed"), 409
    batch.status = status
    record_audit("UPDATE", "batch_orders", batch.id, f"Batch {status.lower()}")
    db.session.commit()
    return jsonify(to_dict(batch))


@bp.delete("/batch-orders/<int:batch_id>")
@role_required("manager")
def delete_batch(batch_id):
    batch = db.session.get(BatchOrder, batch_id)
    if not batch:
        return jsonify(error="Batch order not found"), 404
    record_audit("DELETE", "batch_orders", batch.id, "Deleted supplier batch")
    db.session.delete(batch)
    db.session.commit()
    return "", 204

@bp.get("/owner/briefing")
@role_required("boss")
def owner_briefing():
    from ..m3_sales import expire_pending_bookings
    expire_pending_bookings()
    today = datetime.now(timezone(timedelta(hours=8))).date()
    # Service appointments store local workshop time.
    appointments = ServiceBooking.query.filter(
        ServiceBooking.status == "CONFIRMED", ServiceBooking.scheduled_at >= today,
        ServiceBooking.scheduled_at < today + timedelta(days=1),
    )
    low = Product.query.filter(Product.is_active.is_(True), Product.stock_qty <= Product.reorder_level)
    return jsonify(
        day=today.isoformat(),
        appointments=appointments.count(),
        booked_minutes=sum(duration or 0 for (duration,) in appointments.with_entities(ServiceBooking.duration_minutes)),
        waiting_bookings=ServiceBooking.query.filter_by(status="PENDING").count(),
        packing=SalesOrder.query.filter(SalesOrder.order_type == "ONLINE", SalesOrder.status.in_(["PAID", "PROCESSING"])).count(),
        uncollected=SalesOrder.query.filter_by(status="READY_FOR_PICKUP").count(),
        open_returns=ReturnRequest.query.filter(ReturnRequest.status.in_(["REQUESTED", "APPROVED"])).count(),
        low_count=low.count(),
        stock_watch=[{"id": row.id, "name": row.name, "quantity": row.stock_qty, "reorder": row.reorder_level}
                     for row in low.order_by(Product.stock_qty, Product.id).limit(5)],
    )

SHOP_ZONE = timezone(timedelta(hours=8))
SALES_STATUSES = ("PAID", "PROCESSING", "READY_FOR_PICKUP", "SHIPPED", "DELIVERED", "COMPLETED")


def monthly_activity(start, end):
    # Orders are recorded in UTC by create_order. Appointments
    # use a DATETIME containing the workshop's local clock time.
    sales = net_revenue(SalesOrder.query.filter(
        SalesOrder.status.in_(SALES_STATUSES),
        SalesOrder.created_at >= start.astimezone(timezone.utc).replace(tzinfo=None),
        SalesOrder.created_at < end.astimezone(timezone.utc).replace(tzinfo=None),
    ))
    bookings = ServiceBooking.query.filter(
        ServiceBooking.status.in_(("CONFIRMED", "COMPLETED")),
        ServiceBooking.scheduled_at >= start.replace(tzinfo=None),
        ServiceBooking.scheduled_at < end.replace(tzinfo=None),
    ).count()
    return {"sales": float(sales or 0), "bookings": bookings}


@bp.route("/owner/monthly-target", methods=["GET", "PUT"])
@role_required("boss")
def monthly_target():
    now = datetime.now(SHOP_ZONE)
    start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    previous = (start - timedelta(days=1)).replace(day=1)
    last_days = monthrange(previous.year, previous.month)[1]
    comparable = start if now.day > last_days else previous.replace(
        day=now.day, hour=now.hour, minute=now.minute, second=now.second, microsecond=now.microsecond)
    month = start.date()
    if request.method == "PUT":
        payload = request.get_json(silent=True) or {}
        if payload.get("month") != month.isoformat()[:7]:
            return jsonify(error="The reporting month changed. Refresh before saving."), 409
        try:
            amount = Decimal(str(payload.get("amount")))
            if not amount.is_finite() or not 0 < amount < 10**12 or amount != amount.quantize(Decimal("0.01")):
                raise ValueError
        except (InvalidOperation, ValueError):
            return jsonify(error="Enter a positive target in RM with up to two decimal places."), 400
        if db.engine.dialect.name == "sqlite":
            from sqlalchemy.dialects.sqlite import insert
            statement = insert(MonthlySalesTarget).values(target_month=month, amount=amount)
            statement = statement.on_conflict_do_update(index_elements=["target_month"], set_={"amount": amount})
        else:
            from sqlalchemy.dialects.mysql import insert
            statement = insert(MonthlySalesTarget).values(target_month=month, amount=amount)
            statement = statement.on_duplicate_key_update(amount=amount)
        db.session.execute(statement)
        record_audit("UPDATE", "monthly_sales_targets", detail=f"{month:%Y-%m} sales target RM{amount:.2f}")
        db.session.commit()
    amount = db.session.query(MonthlySalesTarget.amount).filter_by(target_month=month).scalar()
    return jsonify(month=month.isoformat()[:7], previous_month=previous.strftime("%Y-%m"),
                   through=now.strftime("%d %b, %H:%M"), target=float(amount) if amount else None,
                   current=monthly_activity(start, now), previous=monthly_activity(previous, comparable),
                   previous_full=monthly_activity(previous, start))
