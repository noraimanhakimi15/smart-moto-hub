import os
from dotenv import load_dotenv
from flask import Flask, jsonify, request
from flask_cors import CORS
from sqlalchemy import text

from .config import configure
from .extensions import db, jwt, limiter
from . import models  # ensure all ORM tables are registered before create_all()
from .models import EmissionFactor, FAQ, ReturnRequest


def create_app(config_override=None):
    production = os.getenv("SMH_ENV") == "production"
    if not production:
        load_dotenv()
    app = Flask(__name__)
    configure(app)
    if config_override:
        app.config.update(config_override)
    if production:
        from .production import configure_production
        configure_production(app)
    else:
        CORS(app, origins=app.config["CORS_ORIGINS"])
    db.init_app(app)
    from .auth_providers import register_oauth_clients
    app.secret_key = app.secret_key or app.config["JWT_SECRET_KEY"]
    app.config["FRONTEND_URL"] = os.getenv("PUBLIC_APP_URL", "http://localhost:5173").rstrip("/")
    app.config["AUTH_BACKEND_URL"] = os.getenv("AUTH_BACKEND_URL") or app.config["FRONTEND_URL"]
    register_oauth_clients(app)
    jwt.init_app(app)
    limiter.init_app(app)

    @app.before_request
    def require_json_object():
        if request.method in {"POST", "PUT", "PATCH"} and request.is_json and not isinstance(request.get_json(silent=True), dict):
            return jsonify(error="Send a JSON object."), 400

    @app.errorhandler(429)
    def rate_limited(error):
        response = error.get_response()
        response.data = app.json.dumps({"error": "Too many requests. Please try again later."})
        response.content_type = "application/json"
        return response

    from .m1_users import bp as m1
    from .m2_inventory import bp as m2
    from .m3_sales import bp as m3
    from .m4_chatbot import bp as m4
    from .m5_analytics import bp as m5

    for bp in (m1, m2, m3, m4, m5):
        app.register_blueprint(bp)

    # Creates module-specific tables if they are missing. This is additive and
    # does not alter or drop the existing shared tables.
    if not production:
        with app.app_context():
            # Return requests have a reviewed, versioned migration. Do not let an
            # ordinary backend restart silently alter the live database schema.
            db.metadata.create_all(
                bind=db.engine,
                tables=[table for table in db.metadata.sorted_tables if table is not ReturnRequest.__table__],
            )
            if not FAQ.query.first():
                db.session.add_all([
                    FAQ(question="Do you install parts?", answer="Yes, installation is available at the shop. Labour charges depend on the part."),
                    FAQ(question="Opening hours?", answer="Monday to Saturday, 10am to 7pm. Closed Sunday."),
                    FAQ(question="Can I return a wrong part?", answer="Unused parts in original packaging can be exchanged within 7 days."),
                ])
            if not EmissionFactor.query.first():
                db.session.add_all([
                    EmissionFactor(name="Van delivery (diesel)", unit="kg CO2e / trip", value=6.8, source="Illustrative estimate; replace with a cited local source."),
                    EmissionFactor(name="Paper receipt", unit="g per receipt", value=2.5, source="Illustrative estimate; replace with a cited source."),
                    EmissionFactor(name="Delivery savings per consolidated trip", unit="RM / trip", value=25, source="Illustrative estimate; replace with X-One supplier cost evidence."),
                ])
            db.session.commit()

    @app.get("/api/health")
    def health():
        try:
            db.session.execute(text("SELECT 1"))
            return {"status": "ok", "database": "connected"}
        except Exception:
            db.session.rollback()
            return {"status": "error", "database": "unavailable"}, 503

    return app
