from flask import Blueprint

bp = Blueprint("m2_inventory", __name__, url_prefix="/api/inventory")


@bp.get("/ping")
def ping():
    return {"module": "m2_inventory", "status": "ok"}
