from flask import Blueprint, jsonify, request

from flask_jwt_extended import get_jwt, jwt_required

from ..extensions import db
from ..models import (
    Category, MotorcycleModel, Product, ProductCompatibility,
    StockMovement, Supplier,
)
from ..utils import catalogue_product, current_user_id, notify_roles, record_audit, register_crud, role_required, to_dict

bp = Blueprint("m2_inventory", __name__, url_prefix="/api")


@bp.get("/inventory/ping")
def ping():
    return {"module": "m2_inventory", "status": "ok"}


register_crud(bp, Category, "/categories", public_read=True, write_roles=("manager",), delete_roles=("manager",))
register_crud(bp, Supplier, "/suppliers", read_roles=("manager", "staff", "boss"), write_roles=("manager",), delete_roles=("manager",))


@jwt_required(optional=True)
def list_products():
    internal = get_jwt().get("role") in {"manager", "admin", "staff", "boss"}
    query = Product.query if internal else Product.query.filter_by(is_active=True)
    serialize = to_dict if internal else catalogue_product
    return jsonify([serialize(row) for row in query.order_by(Product.id).limit(1000)])


register_crud(bp, Product, "/products", list_handler=list_products, public_read=True, write_roles=("manager",), delete_roles=("manager",))
register_crud(bp, MotorcycleModel, "/motorcycle-models", public_read=True, write_roles=("manager",))


@bp.get("/product-compatibility")
def list_compatibility():
    return jsonify([to_dict(row) for row in ProductCompatibility.query.order_by(
        ProductCompatibility.product_id, ProductCompatibility.motorcycle_model_id
    ).all()])


@bp.put("/product-compatibility/<int:product_id>")
@role_required("manager")
def replace_compatibility(product_id):
    if not db.session.get(Product, product_id):
        return jsonify(error="Product not found"), 404
    data = request.get_json(silent=True) or {}
    model_ids = data.get("motorcycle_model_ids")
    if not isinstance(model_ids, list) or any(not isinstance(value, int) for value in model_ids):
        return jsonify(error="motorcycle_model_ids must be a list of model IDs"), 400
    valid_ids = {row.id for row in MotorcycleModel.query.filter(MotorcycleModel.id.in_(model_ids)).all()}
    if valid_ids != set(model_ids):
        return jsonify(error="One or more motorcycle models do not exist"), 400
    try:
        ProductCompatibility.query.filter_by(product_id=product_id).delete()
        db.session.add_all([
            ProductCompatibility(product_id=product_id, motorcycle_model_id=model_id)
            for model_id in sorted(valid_ids)
        ])
        record_audit("UPDATE", "product_compatibility", product_id, "Updated motorcycle compatibility")
        db.session.commit()
    except Exception:
        db.session.rollback()
        raise
    return jsonify([to_dict(row) for row in ProductCompatibility.query.filter_by(product_id=product_id).all()])


@bp.get("/stock-movements")
@role_required("manager", "boss")
def list_stock_movements():
    rows = StockMovement.query.order_by(StockMovement.id).limit(1000).all()
    return jsonify([to_dict(row) for row in rows])


@bp.post("/stock-movements")
@role_required("manager")
def create_stock_movement():
    data = request.get_json(silent=True) or {}
    try:
        product_id = int(data.get("product_id"))
        quantity = int(data.get("quantity"))
    except (TypeError, ValueError):
        return jsonify(error="Product and a positive quantity are required"), 400
    movement_type = data.get("movement_type")
    product = db.session.get(Product, product_id)
    if not product or movement_type not in {"IN", "OUT", "ADJUST"} or quantity < 0:
        return jsonify(error="Choose a valid product, movement type and non-negative quantity"), 400

    if movement_type == "IN":
        if quantity == 0:
            return jsonify(error="Stock received must be greater than zero"), 400
        product.stock_qty += quantity
        movement_quantity = quantity
    elif movement_type == "OUT":
        if quantity == 0:
            return jsonify(error="Stock issued must be greater than zero"), 400
        if product.stock_qty < quantity:
            return jsonify(error="There is not enough stock for this movement"), 409
        product.stock_qty -= quantity
        movement_quantity = quantity
    else:
        movement_quantity = abs(quantity - product.stock_qty)
        if movement_quantity == 0:
            return jsonify(error="The counted stock matches the current quantity; no adjustment was needed"), 409
        previous_stock = product.stock_qty
        product.stock_qty = quantity

    row = StockMovement(
        product_id=product_id,
        user_id=current_user_id(),
        movement_type=movement_type,
        quantity=movement_quantity,
        reference=(data.get("reference") or "").strip() or None,
        note=(
            f"Physical count set to {quantity} (from {previous_stock})"
            + (f" · {(data.get('note') or '').strip()}" if (data.get("note") or "").strip() else "")
            if movement_type == "ADJUST"
            else (data.get("note") or "").strip() or None
        ),
    )
    db.session.add(row)
    try:
        db.session.flush()
        record_audit("CREATE", "stock_movements", row.id, f"{movement_type} stock for product #{product_id}")
        if product.stock_qty <= product.reorder_level:
            notify_roles(("manager", "boss"), "inventory", "Stock is running low", f"{product.name} now has {product.stock_qty} unit(s), at or below its reorder level of {product.reorder_level}.", entity_type="product", entity_id=product.id, link="/admin/products")
        db.session.commit()
    except Exception:
        db.session.rollback()
        raise
    return jsonify(to_dict(row)), 201
