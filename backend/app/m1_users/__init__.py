from flask import Blueprint

bp = Blueprint("m1_users", __name__, url_prefix="/api/users")


@bp.get("/ping")
def ping():
    return {"module": "m1_users", "status": "ok"}
