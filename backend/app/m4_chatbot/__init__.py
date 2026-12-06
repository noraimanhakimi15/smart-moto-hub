from flask import Blueprint, jsonify, request
from flask_jwt_extended import get_jwt_identity, verify_jwt_in_request

from ..extensions import db
from ..models import ChatLog, FAQ, MotorcycleModel, Product, ProductCompatibility
from ..utils import current_user_id, record_audit, register_crud, role_required, to_dict

bp = Blueprint("m4_chatbot", __name__, url_prefix="/api")


@bp.get("/chatbot/ping")
def ping():
    return {"module": "m4_chatbot", "status": "ok"}


register_crud(bp, FAQ, "/faqs", public_read=True, write_roles=("manager",), delete_roles=("manager",))
register_crud(bp, ChatLog, "/chat-logs", read_roles=("manager", "boss"), write_roles=("manager",), delete_roles=("manager",))


@bp.post("/chatbot/ask")
def ask():
    data = request.get_json(silent=True) or {}
    question = (data.get("message") or "").strip()
    if not question or len(question) > 1000:
        return jsonify(error="Enter a question of 1-1000 characters"), 400

    model = None
    if data.get("motorcycle_model_id"):
        try:
            model = db.session.get(MotorcycleModel, int(data["motorcycle_model_id"]))
        except (TypeError, ValueError):
            return jsonify(error="Choose a valid motorcycle model"), 400
        if model is None:
            return jsonify(error="Motorcycle model not found"), 404

    faq = next((
        row for row in FAQ.query.filter_by(is_active=True).all()
        if row.question.lower().rstrip("? ").strip() in question.lower()
    ), None)
    products = []
    if model:
        query = Product.query.join(
            ProductCompatibility, ProductCompatibility.product_id == Product.id
        ).filter(
            ProductCompatibility.motorcycle_model_id == model.id,
            Product.is_active.is_(True),
            Product.stock_qty > 0,
        )
        budget = data.get("budget")
        if budget not in (None, ""):
            try:
                query = query.filter(Product.selling_price <= float(budget))
            except (TypeError, ValueError):
                return jsonify(error="Budget must be a valid amount"), 400
        products = query.order_by(Product.selling_price).limit(8).all()

    if faq:
        reply = faq.answer
        recommended = []
        provider = "FAQ"
    elif products:
        bike = f"{model.brand} {model.model}"
        reply = f"These compatible parts are in stock for your {bike}. Check the prices below and confirm fitment with staff before purchase."
        recommended = [product.id for product in products]
        provider = "Database rules"
    else:
        bike = f" for {model.brand} {model.model}" if model else ""
        reply = f"I could not find a matching FAQ or compatible in-stock part{bike}. Please ask shop staff to confirm before buying."
        recommended = []
        provider = "Database rules"

    try:
        verify_jwt_in_request(optional=True)
        user_id = current_user_id()
    except Exception:
        user_id = None
    log = ChatLog(
        user_id=user_id,
        motorcycle_model_id=model.id if model else None,
        question=question,
        recommended_product_ids=recommended,
    )
    db.session.add(log)
    db.session.commit()
    return jsonify(reply=reply, products=[to_dict(product) for product in products], chat_log_id=log.id, provider=provider)


@bp.put("/chat-logs/<int:log_id>")
@role_required("manager")
def update_chat_log(log_id):
    log = db.session.get(ChatLog, log_id)
    if not log:
        return jsonify(error="Chat log not found"), 404
    data = request.get_json(silent=True) or {}
    if "flagged_wrong" in data:
        log.flagged_wrong = bool(data["flagged_wrong"])
    record_audit("UPDATE", "chat_logs", log.id, "Updated chatbot review flag")
    db.session.commit()
    return jsonify(to_dict(log))
