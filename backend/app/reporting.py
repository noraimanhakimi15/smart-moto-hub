"""Sales are attributed to the original order day, net of completed refunds."""
from sqlalchemy import func

from .extensions import db
from .models import ReturnRequest, SalesOrder
from .utils import to_dict


def refund_totals(order_ids):
    if not order_ids:
        return {}
    return dict(db.session.query(ReturnRequest.order_id, func.sum(ReturnRequest.refund_amount))
                .filter(ReturnRequest.status == "REFUNDED", ReturnRequest.order_id.in_(order_ids))
                .group_by(ReturnRequest.order_id).all())


def sales_rows(orders):
    refunds = refund_totals([order.id for order in orders])
    return [dict(to_dict(order), net_sales=float(order.total_amount - refunds.get(order.id, 0)))
            for order in orders]


def net_revenue(query):
    totals = db.session.query(ReturnRequest.order_id, func.sum(ReturnRequest.refund_amount).label("amount")).filter(
        ReturnRequest.status == "REFUNDED"
    ).group_by(ReturnRequest.order_id).subquery()
    return query.outerjoin(totals, totals.c.order_id == SalesOrder.id).with_entities(
        func.sum(SalesOrder.total_amount - func.coalesce(totals.c.amount, 0))
    ).scalar() or 0
