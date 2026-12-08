from flask import Blueprint, current_app, jsonify
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from .extensions import db

bp = Blueprint("database", __name__, url_prefix="/api/database")


@bp.get("/ping")
def ping():
    if not current_app.config.get("DATABASE_CONFIGURED"):
        return jsonify({"status": "not_configured"}), 503

    try:
        db.session.execute(text("SELECT 1"))
    except SQLAlchemyError:
        current_app.logger.exception("Database health check failed")
        return jsonify({"status": "unavailable"}), 503

    return jsonify({"status": "ok"})
