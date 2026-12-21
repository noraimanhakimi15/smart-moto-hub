"""Staff performance: the work each person did, kept apart from sales revenue.

Online revenue belongs to the online channel only. Packing, pickups and shipping
are counted as work, never as extra sales, so no ringgit is counted twice.
Work is read from the audit log, which records who changed each order."""
from datetime import datetime, timedelta

from flask import jsonify, request
from flask_jwt_extended import get_jwt

from ..models import AuditLog, Role, SalesOrder, User
from ..reporting import sales_rows
from ..utils import current_user_id, role_required
from . import bp

COUNTED = {"PAID", "PROCESSING", "READY_FOR_PICKUP", "SHIPPED", "DELIVERED", "COMPLETED"}
STATUS_PREFIX = "Order status changed to "


def period():
    """Malaysian calendar days from the date pickers, as UTC bounds."""
    start, end = [datetime.strptime(request.args[key], "%Y-%m-%d") if request.args.get(key) else None
                  for key in ("date_from", "date_to")]
    if start and end and start > end:
        raise ValueError("Start date must be on or before the end date")
    return (start - timedelta(hours=8) if start else None, end + timedelta(hours=16) if end else None)


def within(query, column, start, end):
    if start:
        query = query.filter(column >= start)
    if end:
        query = query.filter(column < end)
    return query


@bp.get("/sales-report/staff-performance")
@role_required("manager", "staff", "boss")
def staff_performance():
    try:
        start, end = period()
    except (ValueError, OverflowError) as error:
        message = str(error) if "Start date" in str(error) else "Choose valid report dates"
        return jsonify(error=message), 400
    team = User.query.join(Role).filter(Role.name.in_(("staff", "manager"))).order_by(User.full_name).all()
    only = current_user_id() if get_jwt().get("role") == "staff" else request.args.get("staff_id", type=int)
    people = {u.id: u for u in team if not only or u.id == only}
    rows = {uid: dict(id=uid, full_name=u.full_name, role=u.role.name, counter_sales=0, counter_revenue=0.0,
                      packed=0, pickups=0, shipped=0, services=0, trade_ins=0, avg_hours=None)
            for uid, u in people.items()}

    pos = within(SalesOrder.query.filter(SalesOrder.order_type == "POS", SalesOrder.status.in_(COUNTED),
                                         SalesOrder.staff_id.in_(people)), SalesOrder.created_at, start, end)
    for order in sales_rows(pos.all()):
        row = rows[order["staff_id"]]
        row["counter_sales"] += 1
        row["counter_revenue"] = round(row["counter_revenue"] + order["net_sales"], 2)

    events = within(AuditLog.query.filter(AuditLog.user_id.in_(people), AuditLog.entity.in_(
        ("orders", "service_bookings", "trade_ins", "replacement_inspections"))), AuditLog.created_at, start, end).all()
    order_ids = {e.entity_id for e in events if e.entity == "orders"}
    orders = {o.id: o for o in SalesOrder.query.filter(SalesOrder.id.in_(order_ids)).all()} if order_ids else {}
    seen, waits = set(), {}
    for e in events:
        row = rows[e.user_id]
        detail = e.detail or ""
        if e.entity == "orders" and detail.startswith(STATUS_PREFIX):
            status, order = detail[len(STATUS_PREFIX):], orders.get(e.entity_id)
            if not order or order.order_type != "ONLINE" or (e.user_id, status, order.id) in seen:
                continue
            seen.add((e.user_id, status, order.id))
            if status in ("READY_FOR_PICKUP", "SHIPPED"):
                row["packed"] += 1
                waits.setdefault(e.user_id, []).append((e.created_at - order.created_at).total_seconds() / 3600)
            if status == "SHIPPED":
                row["shipped"] += 1
            if status == "COMPLETED" and order.delivery_method == "PICKUP":
                row["pickups"] += 1
        elif e.entity == "service_bookings" and detail == "Workshop service completed":
            row["services"] += 1
        elif ((e.entity == "trade_ins" and e.action == "CREATE") or e.entity == "replacement_inspections") and (e.user_id, e.entity, e.entity_id) not in seen:
            seen.add((e.user_id, e.entity, e.entity_id))
            row["trade_ins"] += 1
    for uid, hours in waits.items():
        rows[uid]["avg_hours"] = round(sum(hours) / len(hours), 4)

    if get_jwt().get("role") == "staff":  # staff see their own work, not shop revenue
        return jsonify(staff=list(rows.values()), team=[], online=None)
    online = within(SalesOrder.query.filter(SalesOrder.order_type == "ONLINE", SalesOrder.status.in_(COUNTED)),
                    SalesOrder.created_at, start, end).all()
    return jsonify(staff=list(rows.values()), team=[{"id": u.id, "full_name": u.full_name} for u in team],
                   online=dict(orders=len(online), revenue=round(sum(o["net_sales"] for o in sales_rows(online)), 2)))
