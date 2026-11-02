from flask import Blueprint

bp = Blueprint("m5_analytics", __name__, url_prefix="/api/analytics")


@bp.get("/ping")
def ping():
    return {"module": "m5_analytics", "status": "ok"}
