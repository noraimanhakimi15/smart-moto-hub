from flask import Blueprint

bp = Blueprint("m4_chatbot", __name__, url_prefix="/api/chatbot")


@bp.get("/ping")
def ping():
    return {"module": "m4_chatbot", "status": "ok"}
