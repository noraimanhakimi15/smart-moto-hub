"""Walk-in inspections and their one-to-one second-hand listings."""
from decimal import Decimal, InvalidOperation

from flask import jsonify, request
from sqlalchemy.exc import IntegrityError

from ..extensions import db
from ..models import Category, Product, StockMovement, TradeIn
from ..photos import PartPhoto, store_photo
from ..utils import current_user_id, record_audit, role_required, to_dict


def save_walk_in(record_id=None):
    payload = request.get_json(silent=True) or {}
    row = TradeIn.query.filter_by(id=record_id).with_for_update().first() if record_id else TradeIn(
        status="ASSESSED", item_condition="UNKNOWN", material="Part", weight_kg=0)
    if not row:
        return jsonify(error="Inspection not found"), 404
    allowed = ("product_desc", "material", "weight_kg", "customer_id", "item_condition",
               "status", "resale_price", "inspection_notes")
    try:
        for key in allowed:
            if key in payload:
                setattr(row, key, payload[key])
        if not isinstance(row.product_desc, str) or not 1 <= len(row.product_desc.strip()) <= 150:
            raise ValueError("Enter a part name up to 150 characters")
        if row.status not in ("ASSESSED","ACCEPTED","LISTED","RECYCLED","REJECTED") or row.item_condition not in ("UNKNOWN","GOOD","FAIR","UNUSABLE"):
            raise ValueError("Select a valid condition and outcome")
        if len(row.inspection_notes or "") > 1000 or not row.material or len(row.material) > 60:
            raise ValueError("Check the material and inspection notes")
        weight = Decimal(str(row.weight_kg))
        if not weight.is_finite() or not 0 <= weight < 100000000:
            raise ValueError("Check the weight")
        price = Decimal(str(row.resale_price or 0))
        if not price.is_finite() or not 0 <= price < 100000000 or price != price.quantize(Decimal(".01")):
            raise ValueError("Enter a valid resale price")
        listed = row.status == "LISTED"
        if listed and (row.item_condition not in ("GOOD","FAIR") or price <= 0):
            raise ValueError("Choose Good or Fair and enter a positive resale price to list the part")
        if record_id is None:
            db.session.add(row)
        db.session.flush()
        listing = Product.query.filter_by(id=row.listing_id).with_for_update().first() if row.listing_id else None
        if listing and listing.stock_qty == 0:
            raise ValueError("This item has already sold. Its inspection is locked.")
        old = db.session.get(PartPhoto, row.photo_url.rsplit("/", 1)[-1]) if row.photo_url else None
        if payload.get("photo_data"):
            row.photo_url = store_photo(payload["photo_data"], public=listed)
            if old:
                db.session.delete(old)
        elif old:
            old.public = listed
        if "public_notes" in payload:
            row.public_notes = str(payload["public_notes"] or "").strip()[:500]
        if listed:
            category_id = payload.get("category_id") or (listing.category_id if listing else None)
            if not category_id or not db.session.get(Category, int(category_id)):
                raise ValueError("Choose a marketplace category")
            if not listing:
                listing = Product(sku=f"USED-WI-{row.id}", stock_qty=1, reorder_level=0,
                                  catalog_source="X-One second-hand")
                db.session.add(listing)
            listing.category_id = int(category_id)
            listing.name = row.product_desc.strip()
            listing.description = f"Condition: {row.item_condition.title()}. " + (row.public_notes or "")
            listing.selling_price = price
            listing.image_url = row.photo_url
            listing.is_active = True
            db.session.flush()
            if not row.listing_id:
                row.listing_id = listing.id
                db.session.add(StockMovement(product_id=listing.id, user_id=current_user_id(), quantity=1,
                    movement_type="IN", reference=f"WI-{row.id}", note="Walk-in trade-in listed"))
        elif listing:
            listing.is_active = False
        record_audit("UPDATE" if record_id else "CREATE", "trade_ins", row.id, f"Walk-in inspection {row.status}")
        db.session.commit()
        return jsonify(to_dict(row)), 200 if record_id else 201
    except (ValueError, TypeError, InvalidOperation, IntegrityError) as exc:
        db.session.rollback()
        return jsonify(error=str(exc) if type(exc) is ValueError and not str(exc).startswith("invalid literal") else "Check the part, price and customer details"), 400


def register_walk_ins(bp):
    @bp.get("/trade-ins")
    @role_required("manager","staff","boss")
    def list_walk_ins():
        return jsonify([to_dict(row) for row in TradeIn.query.order_by(TradeIn.id.desc()).limit(1000)])

    @bp.post("/trade-ins")
    @role_required("staff")
    def create_walk_in():
        return save_walk_in()

    @bp.put("/trade-ins/<int:record_id>")
    @role_required("manager","staff")
    def update_walk_in(record_id):
        return save_walk_in(record_id)

    @bp.delete("/trade-ins/<int:record_id>")
    @role_required("manager")
    def delete_walk_in(record_id):
        row = TradeIn.query.filter_by(id=record_id).with_for_update().first_or_404()
        if row.listing_id:
            return jsonify(error="Keep linked inspections for the stock history"), 409
        if row.photo_url:
            PartPhoto.query.filter_by(key=row.photo_url.rsplit("/",1)[-1]).delete()
        record_audit("DELETE", "trade_ins", row.id, "Deleted unlisted inspection")
        db.session.delete(row)
        db.session.commit()
        return "", 204
