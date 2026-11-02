from flask import Blueprint

bp = Blueprint("m3_sales", __name__, url_prefix="/api/sales")


@bp.get("/ping")
def ping():
    return {"module": "m3_sales", "status": "ok"}
