"""Route-level workflow checks against an isolated in-memory SQLite database."""
import unittest
from unittest.mock import patch
from datetime import datetime, timedelta, timezone

from flask_jwt_extended import create_access_token
from sqlalchemy.dialects.mysql import ENUM
from sqlalchemy.ext.compiler import compiles
from werkzeug.security import generate_password_hash

from app import create_app
from app.extensions import db
from app.models import (
    AuditLog, BatchOrder, Category, EInvoice, EmissionFactor, FAQ, Notification,
    MotorcycleModel, OrderItem, Product, ProductCompatibility, Role, SalesOrder,
    Supplier, TradeIn, User,
)


@compiles(ENUM, "sqlite")
def compile_mysql_enum_for_sqlite(_element, _compiler, **_kw):
    return "VARCHAR(64)"


class ApiWorkflowTests(unittest.TestCase):
    def setUp(self):
        # Never use a developer's live AI key in SQLite workflow tests.
        # ...and never send real email from tests (a developer .env may hold SMTP keys).
        offline = patch.dict("os.environ", {"GEMINI_API_KEY": "", "SMTP_HOST": ""})
        offline.start()
        self.addCleanup(offline.stop)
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
        db.engine.dispose()
        self.context.pop()

    def headers(self, user_id, role):
        with self.app.app_context():
            token = create_access_token(identity=str(user_id), additional_claims={"role": role})
        return {"Authorization": f"Bearer {token}"}

    def online_order(self, paid=True):
        customer = self.headers(3, "customer")
        response = self.client.post("/api/orders", headers=customer, json={
            "order_type": "ONLINE", "items": [{"product_id": 1, "quantity": 1}],
            "invoice_request": {"name": "Demo", "tin": "TEST"}})
        self.assertEqual(response.status_code, 201, response.get_json())
        oid = response.get_json()["id"]
        if paid:
            self.assertEqual(self.client.post(f"/api/orders/{oid}/simulate-payment", headers=customer, json={}).status_code, 200)
        return oid

    def test_timeout_prevents_payment_and_voids_request(self):
        oid = self.online_order(paid=False)
        db.session.get(SalesOrder, oid).created_at -= timedelta(seconds=181)
        db.session.commit()
        customer = self.headers(3, "customer")
        response = self.client.post(f"/api/orders/{oid}/simulate-payment", headers=customer, json={})
        self.assertEqual(response.status_code, 409)
        self.assertEqual(db.session.get(SalesOrder, oid).status, "CANCELLED")
        self.assertEqual(EInvoice.query.filter_by(order_id=oid).one().status, "VOID (sandbox)")
        self.assertEqual(db.session.get(Product, 1).stock_qty, 10)

    def test_orders_require_whole_and_bounded_quantities(self):
        for values in [[True], [1.5], [0], [60, 41]]:
            response = self.client.post("/api/orders", headers=self.headers(3, "customer"), json={
                "order_type": "ONLINE", "items": [{"product_id": 1, "quantity": n} for n in values]})
            self.assertEqual(response.status_code, 400)
        self.assertEqual(SalesOrder.query.count(), 0)

    def test_unavailable_or_repriced_cart_does_not_create_order(self):
        for qty, expected in [(11, 22000), (1, 1999)]:
            response = self.client.post("/api/orders", headers=self.headers(3, "customer"), json={
                "order_type": "ONLINE", "expected_total_sen": expected,
                "items": [{"product_id": 1, "quantity": qty}]})
            self.assertEqual(response.status_code, 409)
        self.assertEqual(SalesOrder.query.count(), 0)

    def test_pickup_returns_start_at_collection(self):
        oid = self.online_order()
        db.session.get(SalesOrder, oid).created_at -= timedelta(days=10)
        db.session.commit()
        for status in ["READY_FOR_PICKUP", "COMPLETED"]:
            result = self.client.put(f"/api/orders/{oid}", headers=self.headers(2, "staff"), json={"status": status})
            self.assertEqual(result.status_code, 200)
        line = OrderItem.query.filter_by(order_id=oid).one()
        response = self.client.post(f"/api/orders/{oid}/returns", headers=self.headers(3, "customer"), json={
            "order_item_id": line.id, "quantity": 1, "reason": "Other", "description": "Wrong fit"})
        self.assertEqual(response.status_code, 201, response.get_json())

    def test_local_day_filter_and_boss_target(self):
        oid = self.online_order()
        boss = self.headers(4, "boss")
        path = "/api/owner/monthly-target"
        month = self.client.get(path, headers=boss).get_json()["month"]
        for amount in [500, 650]:
            response = self.client.put(path, headers=boss, json={"month": month, "amount": amount})
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.get_json()["target"], amount)
            self.assertEqual(response.get_json()["current"]["sales"], 20)
        self.assertEqual(self.client.put(path, headers=self.headers(1, "manager"), json={}).status_code, 403)
        db.session.get(SalesOrder, oid).created_at = datetime(2026, 2, 28, 16, 0)
        db.session.commit()
        for day, count in [("2026-02-28", 0), ("2026-03-01", 1)]:
            report = self.client.get(f"/api/sales-report/data?date_from={day}&date_to={day}", headers=boss)
            self.assertEqual(len(report.get_json()["orders"]), count)
        self.assertEqual(self.client.get("/api/analytics/summary", headers=boss).get_json()["revenue_by_month"][0]["month"], "2026-03")

    def test_service_completion_and_refund_permissions(self):
        from app.models import ServiceBooking
        manager, staff = self.headers(1, "manager"), self.headers(2, "staff")
        now = datetime.now(timezone(timedelta(hours=8))).replace(tzinfo=None)
        b = ServiceBooking(customer_id=3, staff_id=2, customer_name="Test", phone="0123456789",
            bike_model="RS150R", service_type="Consultation", description="Test", requested_at=now,
            status="CONFIRMED", scheduled_at=now + timedelta(days=1), deposit_amount=10, deposit_status="PAID")
        db.session.add(b)
        db.session.commit()
        path = f"/api/bookings/{b.id}/complete"
        self.assertEqual(self.client.post(path, headers=staff, json={}).status_code, 409)
        b.scheduled_at = now - timedelta(hours=1)
        db.session.commit()
        self.assertEqual(self.client.post(path, headers=manager, json={}).status_code, 404)
        for _ in range(2):
            self.assertEqual(self.client.post(path, headers=staff, json={}).get_json()["status"], "COMPLETED")
        self.assertEqual(Notification.query.filter_by(title="Workshop service complete").count(), 1)
        refund = f"/api/bookings/{b.id}/simulate-refund"
        self.assertEqual(self.client.post(refund, headers=manager, json={}).status_code, 409)
        b.status, b.deposit_status = "REJECTED", "REFUND_PENDING"
        db.session.commit()
        self.assertEqual(self.client.post(refund, headers=staff, json={}).status_code, 403)
        for _ in range(2):
            self.assertEqual(self.client.post(refund, headers=manager, json={}).get_json()["deposit_status"], "REFUNDED")
        self.assertEqual(Notification.query.filter_by(title="Deposit refunded").count(), 1)

    def test_pending_return_stops_trade_in_before_and_after_booking(self):
        customer, staff = self.headers(3, "customer"), self.headers(2, "staff")
        when = (datetime.now(timezone(timedelta(hours=8))) + timedelta(days=4)).replace(hour=11, minute=0, second=0, microsecond=0)
        if when.weekday() == 6:
            when += timedelta(days=1)
        for booked in (False, True):
            oid = self.online_order()
            for status in ("READY_FOR_PICKUP", "COMPLETED"):
                self.assertEqual(self.client.put(f"/api/orders/{oid}", headers=staff, json={"status":status}).status_code, 200)
            line = OrderItem.query.filter_by(order_id=oid).one()
            payload = dict(order_id=oid, order_item_id=line.id, customer_name="Test", phone="0123456789",
                           bike_model="RS150R", service_type="Trade-in inspection", description="Swap",
                           requested_at=when.isoformat(), part_name="Used lever")
            if booked:
                bid = self.client.post("/api/bookings", headers=customer, json=payload).get_json()["id"]
                self.assertEqual(self.client.put(f"/api/bookings/{bid}/decision", headers=staff,
                    json={"status":"CONFIRMED","duration_minutes":60}).status_code, 200)
            returned = self.client.post(f"/api/orders/{oid}/returns", headers=customer, json={
                "order_item_id":line.id,"quantity":1,"reason":"Other","description":"Return test"})
            self.assertEqual(returned.status_code, 201)
            if booked:
                response = self.client.post(f"/api/replacement-inspections/{bid}/decision", headers=staff,
                    json={"outcome":"RESALE","notes":"Test","price":10,"points":50})
            else:
                response = self.client.post("/api/bookings", headers=customer, json=payload)
            self.assertEqual(response.status_code, 409)
        self.assertEqual(Product.query.filter_by(catalog_source="X-One second-hand").count(), 0)

    def test_inspection_to_marketplace_and_points(self):
        from app.m3_sales import wallet_balance
        customer, staff = self.headers(3, "customer"), self.headers(2, "staff")
        when = (datetime.now(timezone(timedelta(hours=8))) + timedelta(weeks=5)).replace(hour=11, minute=0, second=0, microsecond=0)
        if when.weekday() == 6:
            when += timedelta(days=1)
        for cancel in [True, False]:
            oid = self.online_order()
            line = OrderItem.query.filter_by(order_id=oid).one()
            payload = dict(order_id=oid, order_item_id=line.id, customer_name="Test", phone="0123456789",
                           bike_model="RS150R", service_type="Trade-in inspection", description="Swap",
                           requested_at=when.isoformat(), part_name="Used lever")
            booking = self.client.post("/api/bookings", headers=customer, json=payload)
            self.assertEqual(booking.status_code, 201, booking.get_json())
            bid = booking.get_json()["id"]
            self.assertEqual(self.client.post("/api/bookings", headers=customer, json=payload).status_code, 409)
            self.assertEqual(self.client.put(f"/api/bookings/{bid}/decision", headers=staff,
                json={"status": "CONFIRMED", "duration_minutes": 60}).status_code, 200)
            path = f"/api/replacement-inspections/{bid}/decision"
            inspection = {"outcome": "RESALE", "points": 150, "price": 12, "notes": "Good condition"}
            if cancel:
                self.assertEqual(self.client.put(f"/api/orders/{oid}", headers=staff, json={"status":"CANCELLED"}).status_code, 200)
                self.assertEqual(self.client.post(path, headers=staff, json=inspection).status_code, 409)
                self.assertEqual(wallet_balance(3), 0)
                continue
            self.assertEqual(self.client.post(f"/api/bookings/{bid}/complete", headers=staff, json={}).status_code, 409)
            for invalid in ({"listing_name": " "}, {"image_url": "http://example.org/image"},
                            {"image_url": "https://user@example.org/image"}, {"image_url": 42}):
                self.assertEqual(self.client.post(path, headers=staff, json={**inspection, **invalid}).status_code, 400)
            inspection.update(listing_name="Silver lever", image_url="https://example.org/lever.webp")
            accepted = self.client.post(path, headers=staff, json=inspection)
            self.assertEqual(accepted.status_code, 200, accepted.get_json())
            self.assertEqual(self.client.post(path, headers=staff, json=inspection).status_code, 409)
            listing = db.session.get(Product, accepted.get_json()["listing_id"])
            self.assertEqual((listing.name, listing.image_url), ("Silver lever", inspection["image_url"]))
            self.assertEqual((listing.stock_qty, listing.catalog_source), (1, "X-One second-hand"))
            self.assertEqual(wallet_balance(3), 170)
            self.assertEqual(self.client.put(f"/api/orders/{oid}", headers=staff, json={"status":"CANCELLED"}).status_code, 409)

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

    def test_email_signup_must_be_confirmed_before_login(self):
        from app.m1_users import verification
        from app.models import CustomerEmailVerification
        details = {"full_name": "Confirm Me", "email": "confirm.me@test.local", "password": "ConfirmPass123!"}
        settings = ({}, 587, "starttls", "http://localhost:5173")
        with patch.object(verification, "email_ready", return_value=settings), patch.object(verification.MAIL_POOL, "submit") as queued:
            created = self.client.post("/api/users/register", json=details)
            self.assertEqual(created.status_code, 201, created.get_json())
            self.assertTrue(created.get_json()["verification_required"])
            token = queued.call_args.args[2][-1]
        verification.MAIL_CAPACITY.release()
        blocked = self.client.post("/api/users/login", json=details)
        self.assertEqual((blocked.status_code, blocked.get_json()["code"]), (403, "email_unverified"))
        self.assertEqual(self.client.post("/api/users/verify-email", json={"token": "x" * 43}).status_code, 400)
        self.assertEqual(self.client.post("/api/users/verify-email", json={"token": token}).status_code, 200)
        self.assertEqual(self.client.post("/api/users/verify-email", json={"token": token}).status_code, 400)
        self.assertEqual(CustomerEmailVerification.query.count(), 0)
        self.assertEqual(self.client.post("/api/users/login", json=details).status_code, 200)

    def test_expired_confirmation_link_and_resend(self):
        from app.m1_users import verification
        from app.models import CustomerEmailVerification
        details = {"full_name": "Late Click", "email": "late.click@test.local", "password": "LateClick123!"}
        settings = ({}, 587, "starttls", "http://localhost:5173")
        with patch.object(verification, "email_ready", return_value=settings), patch.object(verification.MAIL_POOL, "submit") as queued:
            user_id = self.client.post("/api/users/register", json=details).get_json()["id"]
            token = queued.call_args.args[2][-1]
            verification.MAIL_CAPACITY.release()
            state = db.session.get(CustomerEmailVerification, user_id)
            state.expires_at = state.requested_at = datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(days=2)
            db.session.commit()
            self.assertEqual(self.client.post("/api/users/verify-email", json={"token": token}).status_code, 400)
            again = self.client.post("/api/users/resend-verification", json={"email": details["email"]})
            self.assertEqual(again.status_code, 200)
            self.assertEqual(queued.call_count, 2)
            new_token = queued.call_args.args[2][-1]
            verification.MAIL_CAPACITY.release()
            # a second request straight away is ignored, and unknown emails get the same reply
            self.client.post("/api/users/resend-verification", json={"email": details["email"]})
            self.assertEqual(self.client.post("/api/users/resend-verification", json={"email": "nobody@test.local"}).status_code, 200)
            self.assertEqual(queued.call_count, 2)
        self.assertEqual(self.client.post("/api/users/verify-email", json={"token": new_token}).status_code, 200)
        self.assertEqual(self.client.post("/api/users/login", json=details).status_code, 200)

    def test_staff_performance_counts_online_work_without_double_revenue(self):
        from app.models import SalesOrder
        db.session.add_all([
            SalesOrder(id=50, customer_id=3, order_type="ONLINE", status="PAID", delivery_method="PICKUP", total_amount=100),
            SalesOrder(id=51, staff_id=2, order_type="POS", status="COMPLETED", payment_method="CASH", total_amount=40),
        ])
        db.session.commit()
        staff = self.headers(2, "staff")
        for status in ("READY_FOR_PICKUP", "COMPLETED"):
            self.assertEqual(self.client.put("/api/orders/50", headers=staff, json={"status": status}).status_code, 200)
        report = self.client.get("/api/sales-report/staff-performance", headers=self.headers(1, "manager")).get_json()
        worker = next(row for row in report["staff"] if row["id"] == 2)
        self.assertEqual((worker["counter_sales"], worker["counter_revenue"]), (1, 40.0))
        self.assertEqual((worker["packed"], worker["pickups"], worker["shipped"]), (1, 1, 0))
        self.assertEqual(report["online"], {"orders": 1, "revenue": 100.0})
        own = self.client.get("/api/sales-report/staff-performance", headers=staff).get_json()
        self.assertEqual([row["id"] for row in own["staff"]], [2])
        self.assertIsNone(own["online"])
        self.assertEqual(self.client.get("/api/sales-report/staff-performance", headers=self.headers(3, "customer")).status_code, 403)
        self.assertEqual(self.client.get("/api/sales-report/staff-performance?date_from=2026-02-01&date_to=2026-01-01", headers=staff).status_code, 400)

    def test_report_credits_actual_handover_and_ignores_inspection_edits(self):
        db.session.add(User(id=5, role_id=2, full_name="Other", email="other@test.local", password_hash="unused"))
        db.session.add(SalesOrder(id=52, customer_id=3, order_type="ONLINE", status="COMPLETED",
                                  delivery_method="PICKUP", total_amount=80))
        db.session.flush()
        for actor, state in [(2,"READY_FOR_PICKUP"), (5,"COMPLETED")]:
            db.session.add(AuditLog(user_id=actor, entity="orders", entity_id=52, action="UPDATE",
                                    detail="Order status changed to " + state))
        db.session.add(AuditLog(user_id=5, entity="trade_ins", entity_id=1, action="UPDATE", detail="Edited price"))
        db.session.commit()
        path = "/api/sales-report/staff-performance?staff_id=5"
        boss = self.client.get(path, headers=self.headers(4, "boss")).get_json()
        row, = boss["staff"]
        self.assertEqual((row["pickups"],row["packed"],row["trade_ins"],row["counter_revenue"]), (1,0,0,0))
        self.assertEqual(boss["online"]["revenue"],80)
        own, = self.client.get(path, headers=self.headers(2,"staff")).get_json()["staff"]
        self.assertEqual((own["id"],own["packed"],own["pickups"]), (2,1,0))

    def test_customer_can_delete_own_account_but_orders_stay(self):
        from app.models import CustomerAddress, SalesOrder
        db.session.add_all([
            SalesOrder(id=60, customer_id=3, order_type="ONLINE", status="SHIPPED", delivery_method="COURIER", shipping_address="12 Jalan Test, Melaka", shipping_phone="0123456789", total_amount=30),
            CustomerAddress(user_id=3, label="Home", recipient_name="Test Customer", phone="0123456789", address_line="12 Jalan Test", city="Melaka", state="Melaka", postcode="75000"),
        ])
        db.session.commit()
        me = self.headers(3, "customer")
        self.assertEqual(self.client.post("/api/users/me/delete", headers=me, json={"confirm_email": "wrong@test.local"}).status_code, 400)
        busy = self.client.post("/api/users/me/delete", headers=me, json={"confirm_email": "customer@test.local"})
        self.assertEqual(busy.status_code, 409)
        self.assertIn("being prepared or delivered", busy.get_json()["error"])
        db.session.get(SalesOrder, 60).status = "COMPLETED"
        db.session.commit()
        self.assertEqual(self.client.post("/api/users/me/delete", headers=self.headers(2, "staff"), json={"confirm_email": "staff@test.local"}).status_code, 403)
        done = self.client.post("/api/users/me/delete", headers=me, json={"confirm_email": " Customer@test.local "})
        self.assertEqual(done.status_code, 200, done.get_json())
        db.session.expire_all()
        user, order = db.session.get(User, 3), db.session.get(SalesOrder, 60)
        self.assertEqual((user.full_name, user.email, user.is_active), ("Deleted customer", "deleted-3@deleted.invalid", False))
        self.assertEqual((order.customer_id, order.total_amount, order.shipping_address), (3, 30, None))
        self.assertEqual(CustomerAddress.query.filter_by(user_id=3).count(), 0)
        self.assertEqual(self.client.get("/api/users/me", headers=me).status_code, 401)
        self.assertEqual(self.client.post("/api/users/login", json={"email": "customer@test.local", "password": "CustomerPassword123!"}).status_code, 401)

    def test_customer_catalogue_and_session_permissions(self):
        public = self.client.get("/api/products").get_json()[0]
        customer = self.headers(3, "customer")
        self.assertEqual(public, self.client.get("/api/products", headers=customer).get_json()[0])
        self.assertNotIn("cost_price", public)
        self.assertNotIn("supplier_id", public)
        self.assertNotIn("reorder_level", public)
        manager = self.headers(1, "manager")
        self.assertIn("cost_price", self.client.get("/api/products", headers=manager).get_json()[0])
        account = db.session.get(User, 1)
        account.role_id = 2
        db.session.commit()
        self.assertEqual(self.client.get("/api/users/me", headers=manager).status_code, 401)
        account.is_active = False
        db.session.commit()
        self.assertEqual(self.client.get("/api/users/me", headers=self.headers(1, "staff")).status_code, 401)

    def test_catalogue_read_accepts_json_content_type_without_body(self):
        response = self.client.get("/api/products", content_type="application/json")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.get_json()[0]["sku"], "TEST-PAD")

    def test_login_limits_and_request_validation(self):
        self.assertEqual(self.client.post("/api/users/register", json=[]).status_code, 400)
        self.assertEqual(self.client.post("/api/users/register", json={"email": 5}).status_code, 400)
        for _ in range(10):
            result = self.client.post("/api/users/login", json={"email": "test@example.test", "password": "example"})
            self.assertEqual(result.status_code, 401)
        limited = self.client.post("/api/users/login", json={})
        self.assertEqual(limited.status_code, 429)
        self.assertIn("Retry-After", limited.headers)

    def test_only_manager_can_edit_stock_and_compatibility(self):
        staff = self.headers(2, "staff")
        self.assertEqual(self.client.post("/api/stock-movements", headers=staff, json={
            "product_id": 1, "movement_type": "IN", "quantity": 2,
        }).status_code, 403)
        self.assertEqual(self.client.put("/api/product-compatibility/1", headers=staff, json={
            "motorcycle_model_ids": [1],
        }).status_code, 403)
        headers = self.headers(1, "manager")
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

    def test_pos_sale_deducts_stock_and_provides_receipt_by_default(self):
        response = self.client.post("/api/orders", headers=self.headers(2, "staff"), json={
            "order_type": "POS", "payment_method": "CASH",
            "items": [{"product_id": 1, "quantity": 2}],
        })
        self.assertEqual(response.status_code, 201, response.get_json())
        order = db.session.get(SalesOrder, response.get_json()["id"])
        self.assertEqual(order.status, "COMPLETED")
        self.assertEqual(float(order.total_amount), 40.0)
        self.assertEqual(db.session.get(Product, 1).stock_qty, 8)
        self.assertEqual(EInvoice.query.filter_by(order_id=order.id).count(), 0)
        receipt = self.client.get(f"/api/receipts/{order.id}", headers=self.headers(2, "staff"))
        self.assertEqual(receipt.status_code, 200)
        self.assertEqual(receipt.get_json()["total"], 40)
        self.assertEqual(receipt.get_json()["payment_method"], "CASH")

    def test_cancelling_pos_sale_restores_stock_and_voids_demo_invoice(self):
        headers = self.headers(2, "staff")
        created = self.client.post("/api/orders", headers=headers, json={
            "invoice_request": {"name": "Demo Buyer", "tin": "TEST-TIN"},
            "order_type": "POS", "payment_method": "CASH",
            "items": [{"product_id": 1, "quantity": 2}],
        })
        order_id = created.get_json()["id"]
        self.assertEqual(db.session.get(Product, 1).stock_qty, 8)

        self.assertEqual(created.status_code, 201)
        self.assertEqual(EInvoice.query.filter_by(order_id=order_id).one().status, "ISSUED (sandbox)")
        forbidden = self.client.post(f"/api/orders/{order_id}/void", headers=headers, json={"reason": "Entered incorrectly"})
        self.assertEqual(forbidden.status_code, 403, forbidden.get_json())
        manager_headers = self.headers(1, "manager")
        missing_reason = self.client.post(f"/api/orders/{order_id}/void", headers=manager_headers, json={})
        self.assertEqual(missing_reason.status_code, 400, missing_reason.get_json())
        cancelled = self.client.post(f"/api/orders/{order_id}/void", headers=manager_headers, json={"reason": "Entered incorrectly"})
        self.assertEqual(cancelled.status_code, 200, cancelled.get_json())
        self.assertEqual(db.session.get(Product, 1).stock_qty, 10)
        invoice = EInvoice.query.filter_by(order_id=order_id).first()
        self.assertTrue(invoice.status.startswith("VOID"))
        second_void = self.client.post(f"/api/orders/{order_id}/void", headers=manager_headers, json={"reason": "Duplicate attempt"})
        self.assertEqual(second_void.status_code, 409, second_void.get_json())

    def test_online_checkout_is_pending_until_simulation_then_scopes_customer_data(self):
        customer_headers = self.headers(3, "customer")
        created = self.client.post("/api/orders", headers=customer_headers, json={
            "order_type": "ONLINE", "delivery_method": "COURIER",
            "invoice_request": {"name": "Demo Buyer", "tin": "TEST-TIN"},
            "shipping_address": "12 Test Road, Melaka, 75000",
            "shipping_phone": "0123456789",
            "items": [{"product_id": 1, "quantity": 2}],
        })
        self.assertEqual(created.status_code, 201, created.get_json())
        order_id = created.get_json()["id"]
        self.assertEqual(created.get_json()["status"], "PENDING")
        self.assertEqual(float(created.get_json()["total_amount"]), 50.0)
        self.assertEqual(db.session.get(Product, 1).stock_qty, 10)

        self.assertEqual(EInvoice.query.filter_by(order_id=order_id).one().status, "REQUESTED")
        self.assertEqual(self.client.get("/api/e-invoices", headers=customer_headers).get_json(), [])
        self.assertEqual(self.client.get(f"/api/receipts/{order_id}", headers=customer_headers).status_code, 404)
        paid = self.client.post(f"/api/orders/{order_id}/simulate-payment", headers=customer_headers, json={"bank": "Demo bank"})
        self.assertEqual(paid.status_code, 200, paid.get_json())
        self.assertEqual(paid.get_json()["payment"], "SIMULATED")
        self.assertEqual(db.session.get(Product, 1).stock_qty, 8)
        self.assertEqual(EInvoice.query.filter_by(order_id=order_id).one().status, "ISSUED (sandbox)")
        receipt = self.client.get(f"/api/receipts/{order_id}", headers=customer_headers)
        self.assertEqual(receipt.status_code, 200)
        self.assertEqual(receipt.get_json()["total"], 50.0)
        no_tracking = self.client.put(f"/api/orders/{order_id}", headers=self.headers(2, "staff"), json={"status": "SHIPPED"})
        self.assertEqual(no_tracking.status_code, 400, no_tracking.get_json())
        shipped = self.client.put(f"/api/orders/{order_id}", headers=self.headers(2, "staff"), json={"status": "SHIPPED", "tracking_number": "TRACK-123"})
        self.assertEqual(shipped.status_code, 200, shipped.get_json())
        self.assertEqual(shipped.get_json()["tracking_number"], "TRACK-123")
        analytics = self.client.get("/api/analytics/summary", headers=self.headers(1, "manager"))
        self.assertEqual(analytics.status_code, 200, analytics.get_json())
        self.assertEqual(analytics.get_json()["revenue"], 50.0)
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

    def test_paid_pickup_receipt_packing_and_collection(self):
        customer = self.headers(3, "customer")
        staff = self.headers(2, "staff")
        created = self.client.post("/api/orders", headers=customer, json={
            "order_type": "ONLINE", "delivery_method": "PICKUP", "payment_method": "FPX",
            "items": [{"product_id": 1, "quantity": 2}],
        })
        self.assertEqual(created.status_code, 201, created.get_json())
        order_id = created.get_json()["id"]
        path = f"/api/orders/{order_id}"
        receipt_path = f"/api/receipts/{order_id}"

        def transition(status, actor=staff):
            return self.client.put(path, headers=actor, json={"status": status})

        def visible_status(actor):
            orders = self.client.get("/api/orders", headers=actor).get_json()
            return next(o["status"] for o in orders if o["id"] == order_id)

        self.assertEqual(visible_status(customer), "PENDING")
        self.assertEqual(self.client.get(receipt_path, headers=customer).status_code, 404)
        self.assertEqual(transition("READY_FOR_PICKUP").status_code, 409)
        for _ in range(2):
            paid = self.client.post(path + "/simulate-payment", headers=customer, json={"bank": "Demo bank"})
            self.assertEqual(paid.status_code, 200, paid.get_json())
            self.assertEqual(paid.get_json()["order"]["status"], "PROCESSING")
        self.assertEqual(visible_status(staff), "PROCESSING")
        receipt = self.client.get(receipt_path, headers=customer).get_json()
        other = self.client.post("/api/users/register", json={
            "full_name": "Another Customer", "email": "separate@example.test", "password": "DifferentAccount123!"
        })
        self.assertEqual(other.status_code, 201)
        other_headers = self.headers(other.get_json()["id"], "customer")
        self.assertEqual(self.client.get(receipt_path, headers=other_headers).status_code, 404)
        self.assertEqual(receipt["total"], 40)
        self.assertEqual(receipt["payment_method"], "FPX_SANDBOX")
        self.assertEqual(receipt["items"][0]["quantity"], 2)
        self.assertEqual(receipt["items"][0]["unit_price"], 20)
        self.assertFalse(EInvoice.query.filter_by(order_id=order_id).count())
        self.assertEqual(transition("COMPLETED").status_code, 409)
        self.assertEqual(transition("SHIPPED").status_code, 409)
        for status, title in [("READY_FOR_PICKUP", "Your order is ready for pickup"),
                              ("COMPLETED", "Order collected")]:
            self.assertEqual(transition(status, customer).status_code, 403)
            for _ in range(2):
                self.assertEqual(transition(status).status_code, 200)
            self.assertEqual(visible_status(customer), status)
            self.assertEqual(visible_status(staff), status)
            self.assertEqual(Notification.query.filter_by(user_id=3, entity_id=order_id, title=title).count(), 1)
            self.assertEqual(self.client.get(receipt_path, headers=staff).get_json(), receipt)
        self.assertEqual(transition("READY_FOR_PICKUP").status_code, 409)
        self.assertEqual(db.session.get(Product, 1).stock_qty, 8)


    @patch.dict("os.environ", {"SMTP_HOST": "smtp.gmail.com", "SMTP_PORT": "587",
        "SMTP_USERNAME": "sender@test.local", "SMTP_FROM": "", "SMTP_PASSWORD": "abcd efgh ijkl mnop",
        "SMTP_SECURITY": "starttls", "PUBLIC_APP_URL": "http://localhost:5173"})
    def test_gmail_reset_message(self):
        from app.m1_users import recovery
        with patch.object(recovery.smtplib, "SMTP") as smtp:
            client = smtp.return_value
            client.__enter__.return_value = client
            recovery.deliver(*recovery.mail_settings(), "customer@test.local", "example-token")
            client.starttls.assert_called_once()
            client.login.assert_called_once_with("sender@test.local", "abcdefghijklmnop")
            message = client.send_message.call_args.args[0]
            self.assertEqual(message["From"], "sender@test.local")
            self.assertEqual(message["To"], "customer@test.local")
            self.assertIn("http://localhost:5173/#/reset-password?token=example-token", message.get_content())

    def test_google_callback_url_and_checkout_promotion(self):
        from app.auth_providers import oauth_callback_url
        self.app.config["AUTH_BACKEND_URL"] = "http://localhost:5000/"
        self.assertEqual(oauth_callback_url("google"), "http://localhost:5000/api/auth/google/callback")
        product = db.session.get(Product, 1)
        product.promo_price = 15
        db.session.commit()
        oid = self.online_order()
        self.assertEqual(db.session.get(SalesOrder, oid).total_amount, 15)

    def test_contact_details_are_for_managers_only(self):
        for uid, role in [(2, "staff"), (4, "boss"), (1, "manager")]:
            rows = self.client.get("/api/users", headers=self.headers(uid, role)).get_json()
            self.assertTrue(rows)
            for row in rows:
                self.assertEqual("email" in row, role == "manager")
                self.assertEqual("phone" in row, role == "manager")

    def test_password_change_replaces_customer_session(self):
        old = self.headers(3, "customer")
        response = self.client.post("/api/users/me/password", headers=old, json={
            "current_password": "CustomerPassword123!", "new_password": "DifferentPassword123!"})
        self.assertEqual(response.status_code, 200)
        fresh = {"Authorization": "Bearer " + response.get_json()["access_token"]}
        self.assertEqual(self.client.get("/api/users/me", headers=old).status_code, 401)
        self.assertEqual(self.client.get("/api/users/me", headers=fresh).status_code, 200)

    def test_google_callback_requires_verified_customer_identity(self):
        from app.m1_users import oauth
        with patch.object(oauth, "create_client") as provider:
            profile = {"sub": "example", "email": "new@test.local", "email_verified": False}
            provider.return_value.authorize_access_token.return_value = {"userinfo": profile}
            path = "/api/auth/google/callback"
            self.assertIn("provider_failed", self.client.get(path).location)
            profile.update(email="staff@test.local", email_verified=True)
            self.assertIn("account_exists", self.client.get(path).location)
            profile["email"] = "new@test.local"
            for _ in range(2):
                self.assertIn("/#/auth/callback?", self.client.get(path).location)
            self.assertEqual(User.query.filter_by(email="new@test.local").one().role_id, 3)

    def test_recovery_link_changes_password_and_revokes_old_session(self):
        from app.m1_users import recovery
        old_headers = self.headers(3, "customer")
        with patch.object(recovery, "mail_settings", return_value=({}, 587, "starttls", "http://localhost")), patch.object(recovery.MAIL_POOL, "submit") as queued:
            response = self.client.post("/api/users/forgot-password", json={"email": "customer@test.local"})
            self.assertEqual(response.status_code, 200)
            token = queued.call_args.args[2][-1]
        recovery.MAIL_CAPACITY.release()
        payload = {"token": token, "password": "ReplacementPassword123!"}
        self.assertEqual(self.client.post("/api/users/reset-password", json=payload).status_code, 200)
        self.assertEqual(self.client.post("/api/users/reset-password", json=payload).status_code, 400)
        self.assertEqual(self.client.get("/api/users/me", headers=old_headers).status_code, 401)
        self.assertEqual(self.client.post("/api/users/login", json={"email": "customer@test.local", "password": payload["password"]}).status_code, 200)
        self.assertEqual(self.client.post("/api/users/login", json={"email": "customer@test.local", "password": "CustomerPassword123!"}).status_code, 401)

    def test_courier_address_tracking_and_completion(self):
        customer = self.headers(3, "customer")
        staff = self.headers(2, "staff")
        payload = {"order_type": "ONLINE", "delivery_method": "COURIER", "items": [{"product_id": 1, "quantity": 1}]}
        self.assertEqual(self.client.post("/api/orders", headers=customer, json=payload).status_code, 400)
        payload.update(shipping_address="123 Test Road, 75000 Melaka", shipping_phone="0123456789")
        created = self.client.post("/api/orders", headers=customer, json=payload)
        self.assertEqual(created.status_code, 201, created.get_json())
        oid = created.get_json()["id"]
        self.assertEqual(self.client.post(f"/api/orders/{oid}/simulate-payment", headers=customer, json={}).status_code, 200)
        for status, expected in [("COMPLETED", 409), ("DELIVERED", 409), ("READY_FOR_PICKUP", 409), ("SHIPPED", 400)]:
            self.assertEqual(self.client.put(f"/api/orders/{oid}", headers=staff, json={"status": status}).status_code, expected)
        for status in ["SHIPPED", "DELIVERED", "COMPLETED"]:
            result = self.client.put(f"/api/orders/{oid}", headers=staff, json={"status": status, "tracking_number": "DEMO123"})
            self.assertEqual(result.status_code, 200, result.get_json())
        self.assertEqual(result.get_json()["tracking_number"], "DEMO123")
        self.assertEqual(result.get_json()["shipping_address"], payload["shipping_address"])

    def test_discounted_refund_restores_points_once(self):
        from app.models import LoyaltyTransaction
        from app.m3_sales import wallet_balance
        db.session.add(LoyaltyTransaction(user_id=3, points=100, reason="Trade-in", reference="TEST-TRADE"))
        db.session.commit()
        customer, staff = self.headers(3, "customer"), self.headers(2, "staff")
        created = self.client.post("/api/orders", headers=customer, json={"order_type": "ONLINE", "delivery_method": "PICKUP", "redeemed_points": 100, "items": [{"product_id": 1, "quantity": 2}]})
        self.assertEqual(created.status_code, 201, created.get_json())
        oid = created.get_json()["id"]
        self.client.post(f"/api/orders/{oid}/simulate-payment", headers=customer, json={})
        for status in ["READY_FOR_PICKUP", "COMPLETED"]:
            self.client.put(f"/api/orders/{oid}", headers=staff, json={"status": status})
        item = OrderItem.query.filter_by(order_id=oid).one()
        returned = self.client.post(f"/api/orders/{oid}/returns", headers=customer, json={"order_item_id": item.id, "quantity": 2, "reason": "Wrong item or variation", "description": "Demo return of both purchased items."})
        self.assertEqual(returned.status_code, 201, returned.get_json())
        rid = returned.get_json()["id"]
        approved = self.client.put(f"/api/returns/{rid}/decision", headers=staff, json={"status": "APPROVED"})
        self.assertEqual(approved.status_code, 200, approved.get_json())
        self.assertEqual(approved.get_json()["refund_amount"], 39)
        for _ in range(2):
            refunded = self.client.post(f"/api/returns/{rid}/simulate-refund", headers=staff, json={})
            self.assertEqual(refunded.status_code, 200)
            self.assertEqual(wallet_balance(3), 100)
        boss = self.headers(4, "boss")
        self.assertEqual(self.client.get("/api/analytics/summary", headers=boss).get_json()["revenue"], 0)
        self.assertEqual(self.client.get("/api/owner/monthly-target", headers=boss).get_json()["current"]["sales"], 0)
        self.assertEqual(self.client.get("/api/sales-report/data", headers=boss).get_json()["orders"][0]["net_sales"], 0)
        self.assertEqual(self.client.get(f"/api/receipts/{oid}", headers=customer).get_json()["total"], 39)


    def test_sales_report_staff_scope_and_management_filter(self):
        db.session.add(User(id=5, role_id=2, full_name="Second Staff", email="second@test.local", password_hash=generate_password_hash("StaffPassword123!")))
        db.session.commit()
        order_ids = {}
        for uid in (2, 5):
            result = self.client.post("/api/orders", headers=self.headers(uid, "staff"), json={"order_type": "POS", "payment_method": "CASH", "items": [{"product_id": 1, "quantity": 1}]})
            self.assertEqual(result.status_code, 201, result.get_json())
            order_ids[uid] = result.get_json()["id"]
        own = self.client.get("/api/sales-report/data?staff_id=5", headers=self.headers(2, "staff"))
        self.assertEqual([row["id"] for row in own.get_json()["orders"]], [order_ids[2]])
        for uid, role in [(1, "manager"), (4, "boss")]:
            headers = self.headers(uid, role)
            all_rows = self.client.get("/api/sales-report/data", headers=headers).get_json()["orders"]
            self.assertEqual(len(all_rows), 2)
            filtered = self.client.get("/api/sales-report/data?staff_id=5", headers=headers).get_json()["orders"]
            self.assertEqual([row["id"] for row in filtered], [order_ids[5]])
            self.assertEqual(self.client.get("/api/sales-report/data?date_from=invalid", headers=headers).status_code, 400)

    def test_expired_recovery_link_is_rejected(self):
        from app.models import CustomerPasswordReset
        from app.m1_users.recovery import digest
        token = "x" * 43
        now = datetime.now(timezone.utc).replace(tzinfo=None)
        db.session.add(CustomerPasswordReset(user_id=3, token_digest=digest(token), credential_digest=digest(db.session.get(User, 3).password_hash), requested_at=now - timedelta(hours=1), expires_at=now - timedelta(minutes=1)))
        db.session.commit()
        result = self.client.post("/api/users/reset-password", json={"token": token, "password": "ReplacementPassword123!"})
        self.assertEqual(result.status_code, 400)

    def test_inbox_is_private_per_user(self):
        db.session.add_all([
            Notification(user_id=2, category="booking", title="Staff update", message="For staff only"),
            Notification(user_id=3, category="sales", title="Customer update", message="For customer only"),
        ])
        db.session.commit()
        staff_headers = self.headers(2, "staff")
        customer_headers = self.headers(3, "customer")
        staff_rows = self.client.get("/api/notifications", headers=staff_headers).get_json()
        customer_rows = self.client.get("/api/notifications", headers=customer_headers).get_json()
        self.assertEqual([row["title"] for row in staff_rows], ["Staff update"])
        self.assertEqual([row["title"] for row in customer_rows], ["Customer update"])
        self.assertEqual(self.client.post(f"/api/notifications/{staff_rows[0]['id']}/read", headers=customer_headers).status_code, 404)

    def test_customer_return_request_and_simulated_refund(self):
        customer_headers = self.headers(3, "customer")
        staff_headers = self.headers(2, "staff")
        created = self.client.post("/api/orders", headers=customer_headers, json={
            "order_type": "ONLINE", "delivery_method": "PICKUP",
            "items": [{"product_id": 1, "quantity": 2}],
        })
        self.assertEqual(created.status_code, 201, created.get_json())
        order_id = created.get_json()["id"]
        self.assertEqual(self.client.post(f"/api/orders/{order_id}/simulate-payment", headers=customer_headers, json={}).status_code, 200)
        ready = self.client.put(f"/api/orders/{order_id}", headers=staff_headers, json={"status": "READY_FOR_PICKUP"})
        self.assertEqual(ready.status_code, 200, ready.get_json())
        completed = self.client.put(f"/api/orders/{order_id}", headers=staff_headers, json={"status": "COMPLETED"})
        self.assertEqual(completed.status_code, 200, completed.get_json())
        item = OrderItem.query.filter_by(order_id=order_id).first()
        request_body = {
            "order_item_id": item.id, "quantity": 2, "reason": "Wrong item or variation",
            "description": "The received item does not match the selected option.",
        }
        invalid_evidence = self.client.post(f"/api/orders/{order_id}/returns", headers=customer_headers, json={**request_body, "evidence_url": "javascript:alert(1)"})
        self.assertEqual(invalid_evidence.status_code, 400, invalid_evidence.get_json())
        for change in ({"quantity": 1.5}, {"quantity": True}, {"evidence_url": "https://[invalid"}):
            invalid = self.client.post(f"/api/orders/{order_id}/returns", headers=customer_headers, json={**request_body, **change})
            self.assertEqual(invalid.status_code, 400)
        requested = self.client.post(f"/api/orders/{order_id}/returns", headers=customer_headers, json=request_body)
        self.assertEqual(requested.status_code, 201, requested.get_json())
        return_id = requested.get_json()["id"]
        duplicate = self.client.post(f"/api/orders/{order_id}/returns", headers=customer_headers, json=request_body)
        self.assertEqual(duplicate.status_code, 409, duplicate.get_json())

        approved = self.client.put(f"/api/returns/{return_id}/decision", headers=staff_headers, json={"status": "APPROVED", "staff_note": "Please bring the item to the shop."})
        self.assertEqual(approved.status_code, 200, approved.get_json())
        self.assertEqual(approved.get_json()["refund_amount"], 40.0)
        refund = self.client.post(f"/api/returns/{return_id}/simulate-refund", headers=staff_headers, json={})
        self.assertEqual(refund.status_code, 200, refund.get_json())
        self.assertEqual(refund.get_json()["return_request"]["status"], "REFUNDED")
        self.assertEqual(refund.get_json()["refund"], "SIMULATED")
        self.assertEqual(self.client.get("/api/returns", headers=customer_headers).get_json()[0]["id"], return_id)

    def test_elapsed_request_cancels_once_and_flags_paid_deposit(self):
        from app.models import ServiceBooking
        booking = ServiceBooking(customer_id=3, customer_name="Test Customer", phone="0123456789",
            bike_model="Demo bike", service_type="Consultation", description="Inspection",
            requested_at=datetime.now() - timedelta(days=2), deposit_status="PAID", deposit_amount=10)
        db.session.add(booking)
        db.session.commit()
        staff = self.headers(2, "staff")
        for _ in range(2):
            self.assertEqual(self.client.get("/api/bookings", headers=staff).get_json(), [])
        self.assertEqual(booking.status, "CANCELLED")
        self.assertEqual(booking.deposit_status, "REFUND_PENDING")
        self.assertEqual(Notification.query.filter_by(title="Booking expired").count(), 1)
        self.assertEqual(self.client.put(f"/api/bookings/{booking.id}/decision", headers=staff, json={"status":"CONFIRMED"}).status_code, 409)

    def test_booking_acceptance_assigns_foreman_and_prevents_overlap(self):
        shop_tz = timezone(timedelta(hours=8))
        requested = datetime.now(shop_tz).replace(second=0, microsecond=0) + timedelta(days=1)
        if requested.weekday() == 6:
            requested += timedelta(days=1)
        requested = requested.replace(hour=10, minute=0)
        customer_headers = self.headers(3, "customer")
        staff_headers = self.headers(2, "staff")
        payload = {
            "customer_name": "Test Customer", "phone": "0123456789", "bike_model": "Honda RS150R",
            "service_type": "Brake pad installation", "description": "Install front brake pads",
            "requested_at": requested.isoformat(),
        }
        first = self.client.post("/api/bookings", headers=customer_headers, json=payload)
        self.assertEqual(first.status_code, 201, first.get_json())
        first_id = first.get_json()["id"]
        paid = self.client.post(f"/api/bookings/{first_id}/simulate-deposit", headers=customer_headers, json={})
        self.assertEqual(paid.status_code, 200, paid.get_json())
        confirmed = self.client.put(f"/api/bookings/{first_id}/decision", headers=staff_headers, json={
            "status": "CONFIRMED", "scheduled_at": requested.isoformat(), "duration_minutes": 60,
        })
        self.assertEqual(confirmed.status_code, 200, confirmed.get_json())
        self.assertEqual(confirmed.get_json()["staff_id"], 2)

        second = self.client.post("/api/bookings", headers=customer_headers, json=payload)
        self.assertEqual(second.status_code, 201, second.get_json())
        second_id = second.get_json()["id"]
        self.client.post(f"/api/bookings/{second_id}/simulate-deposit", headers=customer_headers, json={})
        overlap = self.client.put(f"/api/bookings/{second_id}/decision", headers=staff_headers, json={
            "status": "CONFIRMED", "scheduled_at": requested.isoformat(), "duration_minutes": 60,
        })
        self.assertEqual(overlap.status_code, 409, overlap.get_json())

        rows = self.client.get("/api/bookings", headers=staff_headers).get_json()
        self.assertEqual(rows[0]["id"], first_id)
        self.assertGreaterEqual(len(self.client.get("/api/notifications", headers=customer_headers).get_json()), 3)

    @patch("app.m1_users.reports.mail_client")
    @patch("app.m1_users.reports.mail_settings", return_value=({"SMTP_FROM":"shop@test.local","SMTP_USERNAME":"shop","SMTP_PASSWORD":"stub"},465,"ssl","http://localhost:5173"))
    def test_private_report_flow(self, settings, smtp):
        url = "/api/reports"
        customer, boss = self.headers(3,"customer"), self.headers(4,"boss")
        data = dict(subject="Damaged box", details="Private issue")
        for role, uid in [("staff",2), ("manager",1)]:
            self.assertEqual(self.client.get(url, headers=self.headers(uid,role)).status_code,403)
        self.assertEqual(self.client.post(url, headers=boss,json=data).status_code,403)
        self.assertEqual(self.client.post(url, headers=customer,json={}).status_code,400)
        result=self.client.post(url,headers=customer,json=data)
        self.assertEqual(result.status_code,201)
        sent = smtp.return_value.__enter__.return_value.send_message.call_args.args[0]
        self.assertEqual(sent["To"],"customer@test.local")
        self.assertIn("Thank you",sent.get_content())
        self.assertNotIn("Private issue",sent.get_content())
        self.assertEqual(Notification.query.filter_by(category="support").count(),2)
        db.session.add(User(id=5,role_id=3,full_name="Other",email="other@test.local",password_hash="unused"))
        db.session.commit()
        self.assertEqual(self.client.get(url,headers=self.headers(5,"customer")).get_json(),[])
        updates = url + "/" + str(result.get_json()["id"]) + "/updates"
        self.assertEqual(self.client.post(updates,headers=customer,json={"status":"Resolved"}).status_code,403)
        self.assertEqual(self.client.post(updates,headers=boss,json={"status":"In progress","message":"Checking now"}).status_code,201)
        smtp.side_effect=OSError()
        self.assertEqual(self.client.post(updates,headers=boss,json={"status":"Resolved"}).get_json()["email_state"],"Failed")
        row=self.client.get(url,headers=customer).get_json()[0]
        self.assertEqual(row["status"],"Resolved")
        self.assertEqual(row["updates"][1]["message"],"Checking now")
        self.assertEqual(Notification.query.filter_by(category="support",user_id=3).count(),3)

    def test_customer_tutorial(self):
        self.assertEqual(len(self.client.get("/api/chatbot/guide").get_json()), 12)
        for question, phrase in [("how to sell second hand item", "Book inspection"),
                                 ("macam mana nak jual barang", "staf"),
                                 ("how do I order", "Place order"),
                                 ("how to report a problem", "My reports")]:
            body = self.client.post("/api/chatbot/ask", json={"message":question}).get_json()
            self.assertIn(phrase, body["reply"])
            self.assertTrue(body["action"]["path"].startswith("/shop"))
            self.assertEqual(body["products"], [])

    def test_chatbot_finds_exact_catalogue_code(self):
        response = self.client.post("/api/chatbot/ask", json={"message": "Show me test-pad"})
        self.assertEqual(response.get_json()["provider"], "Catalogue")
        self.assertEqual([p["sku"] for p in response.get_json()["products"]], ["TEST-PAD"])

    def test_chatbot_does_not_substitute_unrelated_parts(self):
        response = self.client.post("/api/chatbot/ask", json={"message": "RS150R panniers"})
        self.assertEqual(response.get_json()["products"], [])

    def test_chatbot_uses_faq_and_compatible_database_records(self):
        faq = self.client.post("/api/chatbot/ask", json={"message": "What are opening hours?"})
        self.assertEqual(faq.status_code, 200, faq.get_json())
        self.assertEqual(faq.get_json()["provider"], "FAQ")

        fit = self.client.post("/api/chatbot/ask", json={
            "message": "Need brake pads", "motorcycle_model_id": 1, "budget": 25,
        })
        self.assertEqual(fit.status_code, 200, fit.get_json())
        self.assertEqual([product["id"] for product in fit.get_json()["products"]], [1])

    def test_walkin_photo_publication_lifecycle(self):
        import base64
        from io import BytesIO
        from PIL import Image
        staff = self.headers(2, "staff")
        image = BytesIO()
        Image.new("RGB", (20, 20), "yellow").save(image, "JPEG")
        data = "data:image/jpeg;base64," + base64.b64encode(image.getvalue()).decode()
        part = dict(product_desc="Silver rim", item_condition="GOOD", status="ACCEPTED",
                    resale_price=100, photo_data=data, inspection_notes="private", public_notes="Light wear")
        created = self.client.post("/api/trade-ins", headers=staff, json=part)
        self.assertEqual(created.status_code, 201, created.get_json())
        result = created.get_json()
        path = "/api/trade-ins/" + str(result["id"])
        self.assertEqual(self.client.get(result["photo_url"]).status_code, 404)
        publish = {"status":"LISTED", "category_id":1}
        for _ in range(2):
            saved = self.client.put(path, headers=staff, json=publish)
            self.assertEqual(saved.status_code, 200, saved.get_json())
        product = Product.query.filter_by(catalog_source="X-One second-hand").one()
        self.assertEqual(product.stock_qty, 1)
        self.assertNotIn("private", product.description)
        self.assertIn("Light wear", product.description)
        self.assertEqual(self.client.get(product.image_url).mimetype, "image/jpeg")
        self.assertEqual(self.client.put(path, headers=staff, json={"status":"ACCEPTED"}).status_code, 200)
        self.assertFalse(product.is_active)
        self.assertEqual(self.client.get(product.image_url).status_code, 404)

    def test_walkin_publishing_guards(self):
        payload = dict(product_desc="Clutch lever", status="LISTED", category_id=1, item_condition="GOOD", resale_price=12)
        for changes in [{"resale_price":0},{"item_condition":"UNUSABLE"},{"photo_data":"data:image/jpeg;base64,AAAA"}]:
            self.assertEqual(self.client.post("/api/trade-ins", headers=self.headers(2,"staff"), json={**payload,**changes}).status_code,400)
        self.assertEqual(TradeIn.query.count(), 0)
        for uid, role in [(3, "customer"), (4,"boss")]:
            self.assertEqual(self.client.post("/api/trade-ins", headers=self.headers(uid,role),json=payload).status_code,403)

    def test_google_link_needs_password_and_customer_consent(self):
        from app.m1_users import oauth
        path = "/api/auth/google/callback"
        login = "/api/users/login"
        data = dict(email="customer@test.local",password="CustomerPassword123!",link_google=True)
        with patch.object(oauth, "create_client") as provider:
            provider.return_value.authorize_access_token.return_value = {"userinfo":{
                "sub":"customer-google","email":data["email"],"email_verified":True}}
            self.assertEqual(self.client.post(login,json=data).status_code,400)
            self.assertIn("oauth_link=google", self.client.get(path).location)
            self.assertEqual(self.client.post(login,json=dict(data,password="wrong")).status_code,401)
            self.assertEqual(self.client.post(login,json=dict(data,link_google=False)).status_code,200)
            self.assertIn("oauth_link=google", self.client.get(path).location)
            self.assertEqual(self.client.post(login,json=data).status_code,200)
            self.assertIn("/#/auth/callback?",self.client.get(path).location)

    def test_google_waits_for_own_callback_listener(self):
        with patch.dict(self.app.config, LOCAL_GOOGLE_CALLBACK_PENDING=True):
            response = self.client.get("/api/auth/google")
            self.assertIn("oauth_error=callback_busy", response.location)
            self.assertNotIn("accounts.google.com", response.location)

    def test_google_handles_provider_outage(self):
        from app.m1_users import oauth
        from requests.exceptions import ConnectionError
        with patch.object(oauth, "create_client") as provider:
            provider.return_value.authorize_redirect.side_effect = ConnectionError()
            self.assertIn("oauth_error=unavailable", self.client.get("/api/auth/google").location)
            provider.return_value.authorize_access_token.side_effect = ConnectionError()
            self.assertIn("provider_failed", self.client.get("/api/auth/google/callback").location)

    def test_trade_in_batching_and_analytics_workflows(self):
        db.session.get(Product, 1).stock_qty = 2
        db.session.add(Product(
            id=2, sku="TEST-CHAIN", name="Test chain", category_id=1,
            supplier_id=1, cost_price=15, selling_price=25, stock_qty=0,
            reorder_level=3, is_active=True,
        ))
        db.session.commit()
        admin_headers = self.headers(1, "manager")

        part = {"product_desc": "Scrap brake discs", "material": "Steel", "weight_kg": 2.5}
        self.assertEqual(self.client.post("/api/trade-ins", headers=admin_headers, json=part).status_code, 403)
        trade_in = self.client.post("/api/trade-ins", headers=self.headers(2, "staff"), json=part)
        self.assertEqual(trade_in.status_code, 201, trade_in.get_json())
        self.assertEqual(TradeIn.query.count(), 1)
        before = self.client.get("/api/analytics/summary", headers=admin_headers)
        self.assertEqual(before.get_json()["recycled_metal_kg"], 0)
        trade_id = trade_in.get_json()["id"]
        recycled = self.client.put(f"/api/trade-ins/{trade_id}", headers=admin_headers, json={"status": "RECYCLED"})
        self.assertEqual(recycled.status_code, 200, recycled.get_json())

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

        # A token with an obsolete role is rejected even before its expiry.
        self.assertEqual(self.client.get("/api/analytics/summary", headers=self.headers(1, "admin")).status_code, 401)

    def test_boss_can_read_business_reports_but_cannot_access_audit_or_shop_operations(self):
        headers = self.headers(4, "boss")
        self.assertEqual(self.client.get("/api/dashboard/summary", headers=headers).status_code, 200)
        self.assertEqual(self.client.get("/api/analytics/summary", headers=headers).status_code, 200)
        self.assertEqual(self.client.get("/api/orders", headers=headers).status_code, 200)
        self.assertEqual(self.client.get("/api/audit-logs", headers=headers).status_code, 403)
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
