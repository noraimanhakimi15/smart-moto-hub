"""Route-level workflow checks against an isolated in-memory SQLite database."""
import unittest

from flask_jwt_extended import create_access_token
from sqlalchemy.dialects.mysql import ENUM
from sqlalchemy.ext.compiler import compiles
from werkzeug.security import generate_password_hash

from app import create_app
from app.extensions import db
from app.models import (
    AuditLog, BatchOrder, Category, EInvoice, EmissionFactor, FAQ,
    MotorcycleModel, Product, ProductCompatibility, Role, SalesOrder,
    Supplier, TradeIn, User,
)


@compiles(ENUM, "sqlite")
def compile_mysql_enum_for_sqlite(_element, _compiler, **_kw):
    return "VARCHAR(64)"


class ApiWorkflowTests(unittest.TestCase):
    def setUp(self):
        self.app = create_app({
            "TESTING": True,
            "SECRET_KEY": "test-only-secret",
            "JWT_SECRET_KEY": "test-only-jwt-secret-for-isolated-workflows-123456",
            "SQLALCHEMY_DATABASE_URI": "sqlite://",
            "SQLALCHEMY_ENGINE_OPTIONS": {"pool_pre_ping": True},
            "SQLALCHEMY_TRACK_MODIFICATIONS": False,
        })
        self.context = self.app.app_context()
        self.context.push()
        db.drop_all()
        db.create_all()
        db.session.add_all([
            Role(id=1, name="manager"),
            Role(id=2, name="staff"),
            Role(id=3, name="customer"),
            Role(id=4, name="boss"),
            Category(id=1, name="Brakes"),
            Supplier(id=1, name="Test Supplier"),
            MotorcycleModel(id=1, brand="Honda", model="RS150R", engine_cc=150, year_from=2012),
            User(id=1, role_id=1, full_name="Test Admin", email="admin@test.local", password_hash=generate_password_hash("AdminPassword123!")),
            User(id=2, role_id=2, full_name="Test Staff", email="staff@test.local", password_hash=generate_password_hash("StaffPassword123!")),
            User(id=3, role_id=3, full_name="Test Customer", email="customer@test.local", password_hash=generate_password_hash("CustomerPassword123!")),
            User(id=4, role_id=4, full_name="Test Boss", email="boss@test.local", password_hash=generate_password_hash("BossPassword123!")),
            FAQ(question="Opening hours?", answer="Monday to Saturday, 10am to 7pm."),
            EmissionFactor(id=1, name="Delivery", unit="kg CO2e/trip", value=6.8, source="Test assumption"),
        ])
        db.session.flush()
        db.session.add(Product(
            id=1, sku="TEST-PAD", name="Test brake pad", category_id=1,
            supplier_id=1, cost_price=10, selling_price=20, stock_qty=10,
            reorder_level=3, is_active=True,
        ))
        db.session.add(ProductCompatibility(product_id=1, motorcycle_model_id=1))
        db.session.commit()
        self.client = self.app.test_client()

    def tearDown(self):
        db.session.remove()
        db.drop_all()
        self.context.pop()

    def headers(self, user_id, role):
        with self.app.app_context():
            token = create_access_token(identity=str(user_id), additional_claims={"role": role})
        return {"Authorization": f"Bearer {token}"}

    def test_customer_registration_and_login_write_audit(self):
        response = self.client.post("/api/users/register", json={
            "full_name": "New Customer",
            "email": "new.customer@test.local",
            "password": "NewCustomerPass123!",
        })
        self.assertEqual(response.status_code, 201, response.get_json())
        user_id = response.get_json()["id"]
        self.assertEqual(AuditLog.query.filter_by(user_id=user_id, action="CREATE").count(), 1)

        login = self.client.post("/api/users/login", json={
            "email": "new.customer@test.local",
            "password": "NewCustomerPass123!",
        })
        self.assertEqual(login.status_code, 200, login.get_json())
        self.assertTrue(login.get_json().get("access_token"))
        self.assertEqual(AuditLog.query.filter_by(user_id=user_id, action="LOGIN").count(), 1)

    def test_stock_movement_and_compatibility(self):
        headers = self.headers(2, "staff")
        movement = self.client.post("/api/stock-movements", headers=headers, json={
            "product_id": 1, "movement_type": "IN", "quantity": 2,
        })
        self.assertEqual(movement.status_code, 201, movement.get_json())
        self.assertEqual(db.session.get(Product, 1).stock_qty, 12)

        adjustment = self.client.post("/api/stock-movements", headers=headers, json={
            "product_id": 1, "movement_type": "ADJUST", "quantity": 0,
        })
        self.assertEqual(adjustment.status_code, 201, adjustment.get_json())
        self.assertEqual(adjustment.get_json()["quantity"], 12)
        self.assertEqual(db.session.get(Product, 1).stock_qty, 0)
        no_change = self.client.post("/api/stock-movements", headers=headers, json={
            "product_id": 1, "movement_type": "ADJUST", "quantity": 0,
        })
        self.assertEqual(no_change.status_code, 409)

        compatibility = self.client.put("/api/product-compatibility/1", headers=headers, json={
            "motorcycle_model_ids": [1],
        })
        self.assertEqual(compatibility.status_code, 200, compatibility.get_json())
        self.assertEqual(compatibility.get_json(), [{"product_id": 1, "motorcycle_model_id": 1}])

    def test_pos_sale_deducts_stock_and_issues_demo_invoice(self):
        response = self.client.post("/api/orders", headers=self.headers(2, "staff"), json={
            "order_type": "POS", "payment_method": "CASH",
            "items": [{"product_id": 1, "quantity": 2}],
        })
        self.assertEqual(response.status_code, 201, response.get_json())
        order = db.session.get(SalesOrder, response.get_json()["id"])
        self.assertEqual(order.status, "COMPLETED")
        self.assertEqual(float(order.total_amount), 40.0)
        self.assertEqual(db.session.get(Product, 1).stock_qty, 8)
        self.assertEqual(EInvoice.query.filter_by(order_id=order.id).count(), 1)

    def test_cancelling_pos_sale_restores_stock_and_voids_demo_invoice(self):
        headers = self.headers(2, "staff")
        created = self.client.post("/api/orders", headers=headers, json={
            "order_type": "POS", "payment_method": "CASH",
            "items": [{"product_id": 1, "quantity": 2}],
        })
        order_id = created.get_json()["id"]
        self.assertEqual(db.session.get(Product, 1).stock_qty, 8)

        cancelled = self.client.put(f"/api/orders/{order_id}", headers=headers, json={"status": "CANCELLED"})
        self.assertEqual(cancelled.status_code, 200, cancelled.get_json())
        self.assertEqual(db.session.get(Product, 1).stock_qty, 10)
        invoice = EInvoice.query.filter_by(order_id=order_id).first()
        self.assertTrue(invoice.status.startswith("VOID"))

    def test_online_checkout_is_pending_until_simulation_then_scopes_customer_data(self):
        customer_headers = self.headers(3, "customer")
        created = self.client.post("/api/orders", headers=customer_headers, json={
            "order_type": "ONLINE", "delivery_method": "COURIER",
            "items": [{"product_id": 1, "quantity": 2}],
        })
        self.assertEqual(created.status_code, 201, created.get_json())
        order_id = created.get_json()["id"]
        self.assertEqual(created.get_json()["status"], "PENDING")
        self.assertEqual(float(created.get_json()["total_amount"]), 50.0)
        self.assertEqual(db.session.get(Product, 1).stock_qty, 10)

        paid = self.client.post(f"/api/orders/{order_id}/simulate-payment", headers=customer_headers, json={"bank": "Demo bank"})
        self.assertEqual(paid.status_code, 200, paid.get_json())
        self.assertEqual(paid.get_json()["payment"], "SIMULATED")
        self.assertEqual(db.session.get(Product, 1).stock_qty, 8)
        self.assertEqual(EInvoice.query.filter_by(order_id=order_id).count(), 1)
        retried = self.client.post(f"/api/orders/{order_id}/simulate-payment", headers=customer_headers, json={})
        self.assertEqual(retried.status_code, 200, retried.get_json())
        self.assertEqual(db.session.get(Product, 1).stock_qty, 8)
        self.assertEqual(len(self.client.get("/api/orders", headers=customer_headers).get_json()), 1)

        pending = self.client.post("/api/orders", headers=customer_headers, json={
            "order_type": "ONLINE", "items": [{"product_id": 1, "quantity": 1}],
        })
        pending_id = pending.get_json()["id"]
        cancelled = self.client.post(f"/api/orders/{pending_id}/cancel", headers=customer_headers, json={})
        self.assertEqual(cancelled.status_code, 200, cancelled.get_json())
        self.assertEqual(cancelled.get_json()["status"], "CANCELLED")

        other = self.client.post("/api/users/register", json={
            "full_name": "Other Customer", "email": "other@test.local", "password": "OtherCustomer123!",
        })
        self.assertEqual(other.status_code, 201)
        other_headers = self.headers(other.get_json()["id"], "customer")
        self.assertEqual(self.client.get("/api/orders", headers=other_headers).get_json(), [])
        self.assertEqual(self.client.post(f"/api/orders/{order_id}/simulate-payment", headers=other_headers, json={}).status_code, 404)

    def test_chatbot_uses_faq_and_compatible_database_records(self):
        faq = self.client.post("/api/chatbot/ask", json={"message": "What are opening hours?"})
        self.assertEqual(faq.status_code, 200, faq.get_json())
        self.assertEqual(faq.get_json()["provider"], "FAQ")

        fit = self.client.post("/api/chatbot/ask", json={
            "message": "Need brake pads", "motorcycle_model_id": 1, "budget": 25,
        })
        self.assertEqual(fit.status_code, 200, fit.get_json())
        self.assertEqual([product["id"] for product in fit.get_json()["products"]], [1])

    def test_trade_in_batching_and_analytics_workflows(self):
        db.session.get(Product, 1).stock_qty = 2
        db.session.add(Product(
            id=2, sku="TEST-CHAIN", name="Test chain", category_id=1,
            supplier_id=1, cost_price=15, selling_price=25, stock_qty=0,
            reorder_level=3, is_active=True,
        ))
        db.session.commit()
        admin_headers = self.headers(1, "manager")

        trade_in = self.client.post("/api/trade-ins", headers=admin_headers, json={
            "product_desc": "Scrap brake discs", "material": "Steel", "weight_kg": 2.5,
        })
        self.assertEqual(trade_in.status_code, 201, trade_in.get_json())
        self.assertEqual(TradeIn.query.count(), 1)

        suggested = self.client.post("/api/batch-orders/suggest", headers=admin_headers, json={})
        self.assertEqual(suggested.status_code, 201, suggested.get_json())
        self.assertEqual(len(suggested.get_json()), 1)
        batch_id = suggested.get_json()[0]["id"]
        self.assertEqual(suggested.get_json()[0]["product_ids"], [1, 2])

        approved = self.client.put(f"/api/batch-orders/{batch_id}", headers=admin_headers, json={"status": "APPROVED"})
        self.assertEqual(approved.status_code, 200, approved.get_json())
        summary = self.client.get("/api/analytics/summary", headers=admin_headers)
        self.assertEqual(summary.status_code, 200, summary.get_json())
        self.assertEqual(summary.get_json()["trips_saved"], 1)
        self.assertEqual(summary.get_json()["recycled_metal_kg"], 2.5)
        self.assertEqual(self.client.get("/api/analytics/summary", headers=self.headers(2, "staff")).status_code, 403)

        # Existing unexpired admin tokens keep Manager permissions during migration.
        self.assertEqual(self.client.get("/api/analytics/summary", headers=self.headers(1, "admin")).status_code, 200)

    def test_boss_can_read_business_reports_but_cannot_change_records(self):
        headers = self.headers(4, "boss")
        self.assertEqual(self.client.get("/api/dashboard/summary", headers=headers).status_code, 200)
        self.assertEqual(self.client.get("/api/analytics/summary", headers=headers).status_code, 200)
        self.assertEqual(self.client.get("/api/orders", headers=headers).status_code, 200)
        self.assertEqual(self.client.get("/api/audit-logs", headers=headers).status_code, 200)
        self.assertEqual(self.client.get("/api/batch-orders", headers=headers).status_code, 200)

        self.assertEqual(self.client.post("/api/batch-orders/suggest", headers=headers, json={}).status_code, 403)
        self.assertEqual(self.client.post("/api/stock-movements", headers=headers, json={
            "product_id": 1, "movement_type": "IN", "quantity": 1,
        }).status_code, 403)
        self.assertEqual(self.client.post("/api/orders", headers=headers, json={
            "order_type": "POS", "payment_method": "CASH",
            "items": [{"product_id": 1, "quantity": 1}],
        }).status_code, 403)


if __name__ == "__main__":
    unittest.main()
