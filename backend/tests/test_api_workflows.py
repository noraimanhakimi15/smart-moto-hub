"""Route-level workflow checks against an isolated in-memory SQLite database."""
import unittest
import json
from datetime import datetime, timedelta, timezone
from io import BytesIO
from urllib.error import HTTPError
from unittest.mock import MagicMock, patch

from flask_jwt_extended import create_access_token
from sqlalchemy.dialects.mysql import ENUM
from sqlalchemy.ext.compiler import compiles
from werkzeug.security import generate_password_hash

from app import create_app
from app.extensions import db
from app.email_verification import (
    create_password_reset_token,
    create_verification_token,
    send_password_reset_email,
    send_verification_email,
)
from app.models import (
    AuditLog, BatchOrder, Category, EInvoice, EmissionFactor, FAQ, Notification,
    MotorcycleModel, OrderItem, Payment, Product, ProductCompatibility, Role, SalesOrder,
    ServiceBooking, Supplier, TradeIn, User,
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

    def start_payment(self, headers, target_type, target_id, bank_code="MAYBANK"):
        return self.client.post("/api/payments/sandbox", headers=headers, json={
            "target_type": target_type, "target_id": target_id, "bank_code": bank_code,
        })

    def finish_payment(self, headers, payment_id, result="SUCCEEDED"):
        return self.client.post(f"/api/payments/{payment_id}/sandbox-result", headers=headers, json={"result": result})

    def test_customer_registration_and_login_write_audit(self):
        with patch("app.m1_users.send_verification_email"):
            response = self.client.post("/api/users/register", json={
                "full_name": "New Customer",
                "email": "new.customer@test.local",
                "password": "NewCustomerPass123!",
            })
        self.assertEqual(response.status_code, 201, response.get_json())
        user_id = response.get_json()["user"]["id"]
        user = db.session.get(User, user_id)
        self.assertFalse(user.email_verified)
        self.assertEqual(AuditLog.query.filter_by(user_id=user_id, action="CREATE").count(), 1)

        login_payload = {
            "email": "new.customer@test.local",
            "password": "NewCustomerPass123!",
        }
        blocked_login = self.client.post("/api/users/login", json=login_payload)
        self.assertEqual(blocked_login.status_code, 403)
        self.assertEqual(blocked_login.get_json()["code"], "email_not_verified")

        verification = self.client.post("/api/users/verify-email", json={
            "token": create_verification_token(user),
        })
        self.assertEqual(verification.status_code, 200, verification.get_json())
        self.assertTrue(user.email_verified)
        self.assertEqual(AuditLog.query.filter_by(user_id=user_id, action="VERIFY_EMAIL").count(), 1)

        login = self.client.post("/api/users/login", json=login_payload)
        self.assertEqual(login.status_code, 200, login.get_json())
        self.assertTrue(login.get_json().get("access_token"))
        self.assertEqual(AuditLog.query.filter_by(user_id=user_id, action="LOGIN").count(), 1)

    def test_registration_persists_pending_account_when_email_delivery_fails(self):
        with patch("app.m1_users.send_verification_email", side_effect=RuntimeError("delivery failed")):
            response = self.client.post("/api/users/register", json={
                "full_name": "Pending Customer",
                "email": "pending.customer@test.local",
                "password": "PendingCustomer123!",
            })
        self.assertEqual(response.status_code, 503)
        self.assertTrue(response.get_json()["verification_pending"])
        user = User.query.filter_by(email="pending.customer@test.local").one()
        self.assertFalse(user.email_verified)
        self.assertEqual(self.client.post("/api/users/login", json={
            "email": user.email,
            "password": "PendingCustomer123!",
        }).status_code, 403)

    def test_invalid_email_verification_token_is_rejected(self):
        response = self.client.post("/api/users/verify-email", json={"token": "invalid"})
        self.assertEqual(response.status_code, 400)
        self.assertIn("invalid or has expired", response.get_json()["error"])

    def test_resend_rejection_logs_provider_reason_without_email_address(self):
        self.app.config.update(
            RESEND_API_KEY="test-key",
            EMAIL_FROM="X-One Motorsport <no-reply@x-onemotorsport.store>",
        )
        user = User(
            id=5,
            role_id=3,
            full_name="Test Customer",
            email="blocked@example.com",
            password_hash="not-used",
        )
        provider_error = HTTPError(
            "https://api.resend.com/emails",
            403,
            "Forbidden",
            hdrs=None,
            fp=BytesIO(b'{"message":"Sender blocked@example.com is not allowed"}'),
        )
        with patch("app.email_verification.urllib.request.urlopen", side_effect=provider_error):
            with self.assertLogs("app", level="WARNING") as captured:
                with self.assertRaises(RuntimeError):
                    send_verification_email(user)
        details = "\n".join(captured.output)
        self.assertIn("HTTP 403", details)
        self.assertIn("[email redacted]", details)
        self.assertNotIn("blocked@example.com", details)

    def test_password_reset_request_is_generic_and_link_is_single_use(self):
        manager = db.session.get(User, 1)
        with patch("app.m1_users.send_password_reset_email") as send_reset:
            known = self.client.post("/api/users/forgot-password", json={"email": manager.email})
            unknown = self.client.post("/api/users/forgot-password", json={"email": "missing@test.local"})
        self.assertEqual(known.status_code, 202, known.get_json())
        self.assertEqual(unknown.status_code, 202, unknown.get_json())
        self.assertEqual(known.get_json(), unknown.get_json())
        send_reset.assert_called_once_with(manager)

        old_hash = manager.password_hash
        token = create_password_reset_token(manager)
        reset = self.client.post("/api/users/reset-password", json={
            "token": token, "password": "NewManagerPass123!",
        })
        self.assertEqual(reset.status_code, 200, reset.get_json())
        self.assertNotEqual(manager.password_hash, old_hash)
        replay = self.client.post("/api/users/reset-password", json={
            "token": token, "password": "AnotherManagerPass123!",
        })
        self.assertEqual(replay.status_code, 400, replay.get_json())
        self.assertEqual(self.client.post("/api/users/login", json={
            "email": manager.email, "password": "NewManagerPass123!",
        }).status_code, 200)

    def test_password_reset_email_contains_frontend_reset_link(self):
        self.app.config.update(
            RESEND_API_KEY="test-key",
            EMAIL_FROM="X-One Motorsport <no-reply@x-onemotorsport.store>",
        )
        response = MagicMock()
        response.__enter__.return_value.status = 200
        with patch("app.email_verification.urllib.request.urlopen", return_value=response) as send:
            send_password_reset_email(db.session.get(User, 1))
        payload = json.loads(send.call_args.args[0].data)
        self.assertIn("Reset your X-One Motorsport password", payload["subject"])
        self.assertIn(f"{self.app.config['FRONTEND_URL']}/#/reset-password?token=", payload["html"])
        self.assertIn("one hour", payload["html"])

    def test_unconfigured_social_provider_does_not_start_oauth(self):
        with patch("app.m1_users.oauth.create_client", return_value=None):
            response = self.client.get("/api/auth/google")
        self.assertEqual(response.status_code, 503)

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

    def test_online_checkout_uses_owned_persisted_sandbox_payment(self):
        customer_headers = self.headers(3, "customer")
        created = self.client.post("/api/orders", headers=customer_headers, json={
            "order_type": "ONLINE", "delivery_method": "COURIER",
            "shipping_address": "12 Test Road, Melaka, 75000",
            "shipping_phone": "0123456789",
            "items": [{"product_id": 1, "quantity": 2}],
        })
        self.assertEqual(created.status_code, 201, created.get_json())
        order_id = created.get_json()["id"]
        self.assertEqual(created.get_json()["status"], "PENDING")
        self.assertEqual(float(created.get_json()["total_amount"]), 50.0)
        self.assertEqual(db.session.get(Product, 1).stock_qty, 10)

        staff_attempt = self.start_payment(self.headers(2, "staff"), "ORDER", order_id)
        self.assertEqual(staff_attempt.status_code, 403, staff_attempt.get_json())
        self.assertEqual(db.session.get(Product, 1).stock_qty, 10)
        invalid_bank = self.start_payment(customer_headers, "ORDER", order_id, "DEMO")
        self.assertEqual(invalid_bank.status_code, 400, invalid_bank.get_json())
        attempt = self.start_payment(customer_headers, "ORDER", order_id)
        self.assertEqual(attempt.status_code, 201, attempt.get_json())
        payment_id = attempt.get_json()["id"]
        reused = self.start_payment(customer_headers, "ORDER", order_id)
        self.assertEqual(reused.status_code, 200, reused.get_json())
        self.assertEqual(reused.get_json()["id"], payment_id)
        paid = self.finish_payment(customer_headers, payment_id)
        self.assertEqual(paid.status_code, 200, paid.get_json())
        self.assertEqual(paid.get_json()["payment"]["status"], "SUCCEEDED")
        self.assertEqual(paid.get_json()["order"]["status"], "PROCESSING")
        self.assertEqual(db.session.get(Product, 1).stock_qty, 8)
        self.assertEqual(Payment.query.count(), 1)
        self.assertEqual(EInvoice.query.filter_by(order_id=order_id).count(), 1)
        no_tracking = self.client.put(f"/api/orders/{order_id}", headers=self.headers(2, "staff"), json={"status": "SHIPPED"})
        self.assertEqual(no_tracking.status_code, 400, no_tracking.get_json())
        shipped = self.client.put(f"/api/orders/{order_id}", headers=self.headers(2, "staff"), json={"status": "SHIPPED", "tracking_number": "TRACK-123"})
        self.assertEqual(shipped.status_code, 200, shipped.get_json())
        self.assertEqual(shipped.get_json()["tracking_number"], "TRACK-123")
        analytics = self.client.get("/api/analytics/summary", headers=self.headers(1, "manager"))
        self.assertEqual(analytics.status_code, 200, analytics.get_json())
        self.assertEqual(analytics.get_json()["revenue"], 50.0)
        retried = self.finish_payment(customer_headers, payment_id)
        self.assertEqual(retried.status_code, 200, retried.get_json())
        self.assertEqual(db.session.get(Product, 1).stock_qty, 8)
        self.assertEqual(len(self.client.get("/api/orders", headers=customer_headers).get_json()), 1)

        pending = self.client.post("/api/orders", headers=customer_headers, json={
            "order_type": "ONLINE", "items": [{"product_id": 1, "quantity": 1}],
        })
        pending_id = pending.get_json()["id"]
        pending_attempt = self.start_payment(customer_headers, "ORDER", pending_id)
        self.assertEqual(pending_attempt.status_code, 201, pending_attempt.get_json())
        cancelled = self.client.post(f"/api/orders/{pending_id}/cancel", headers=customer_headers, json={})
        self.assertEqual(cancelled.status_code, 200, cancelled.get_json())
        self.assertEqual(cancelled.get_json()["status"], "CANCELLED")
        cancelled_payment = db.session.get(Payment, pending_attempt.get_json()["id"])
        self.assertEqual(cancelled_payment.status, "CANCELLED")

        with patch("app.m1_users.send_verification_email"):
            other = self.client.post("/api/users/register", json={
                "full_name": "Other Customer", "email": "other@test.local", "password": "OtherCustomer123!",
            })
        self.assertEqual(other.status_code, 201)
        other_user = User.query.filter_by(email="other@test.local").one()
        verified = self.client.post("/api/users/verify-email", json={
            "token": create_verification_token(other_user),
        })
        self.assertEqual(verified.status_code, 200, verified.get_json())
        other_headers = self.headers(other_user.id, "customer")
        self.assertEqual(self.client.get("/api/orders", headers=other_headers).get_json(), [])
        self.assertEqual(self.start_payment(other_headers, "ORDER", order_id).status_code, 404)
        self.assertEqual(self.client.get(f"/api/payments/{payment_id}", headers=other_headers).status_code, 404)

    def test_declined_and_cancelled_sandbox_payments_leave_order_unpaid(self):
        headers = self.headers(3, "customer")
        order = self.client.post("/api/orders", headers=headers, json={
            "order_type": "ONLINE", "items": [{"product_id": 1, "quantity": 2}],
        })
        order_id = order.get_json()["id"]
        attempt = self.start_payment(headers, "ORDER", order_id)
        self.assertEqual(attempt.status_code, 201, attempt.get_json())
        replaced = self.start_payment(headers, "ORDER", order_id, "CIMB")
        self.assertEqual(replaced.status_code, 201, replaced.get_json())
        self.assertEqual(db.session.get(Payment, attempt.get_json()["id"]).status, "CANCELLED")
        cancelled = self.finish_payment(headers, replaced.get_json()["id"], "CANCELLED")
        self.assertEqual(cancelled.get_json()["payment"]["status"], "CANCELLED")
        self.assertEqual(db.session.get(SalesOrder, order_id).status, "PENDING")
        self.assertEqual(db.session.get(Product, 1).stock_qty, 10)

        retry = self.start_payment(headers, "ORDER", order_id, "MAYBANK")
        self.assertEqual(retry.status_code, 201, retry.get_json())
        declined = self.finish_payment(headers, retry.get_json()["id"], "FAILED")
        self.assertEqual(declined.get_json()["payment"]["status"], "FAILED")
        self.assertEqual(db.session.get(SalesOrder, order_id).status, "PENDING")
        self.assertEqual(db.session.get(Product, 1).stock_qty, 10)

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
        attempt = self.start_payment(customer_headers, "ORDER", order_id)
        self.assertEqual(attempt.status_code, 201, attempt.get_json())
        self.assertEqual(self.finish_payment(customer_headers, attempt.get_json()["id"]).status_code, 200)
        completed = self.client.put(f"/api/orders/{order_id}", headers=staff_headers, json={"status": "COMPLETED"})
        self.assertEqual(completed.status_code, 200, completed.get_json())
        item = OrderItem.query.filter_by(order_id=order_id).first()
        request_body = {
            "order_item_id": item.id, "quantity": 2, "reason": "Wrong item or variation",
            "description": "The received item does not match the selected option.",
        }
        invalid_evidence = self.client.post(f"/api/orders/{order_id}/returns", headers=customer_headers, json={**request_body, "evidence_url": "javascript:alert(1)"})
        self.assertEqual(invalid_evidence.status_code, 400, invalid_evidence.get_json())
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
        unpaid_confirmation = self.client.put(f"/api/bookings/{first_id}/decision", headers=staff_headers, json={
            "status": "CONFIRMED", "scheduled_at": requested.isoformat(), "duration_minutes": 60,
        })
        self.assertEqual(unpaid_confirmation.status_code, 409, unpaid_confirmation.get_json())
        attempt = self.start_payment(customer_headers, "BOOKING_DEPOSIT", first_id)
        self.assertEqual(attempt.status_code, 201, attempt.get_json())
        paid = self.finish_payment(customer_headers, attempt.get_json()["id"])
        self.assertEqual(paid.status_code, 200, paid.get_json())
        self.assertEqual(paid.get_json()["payment"]["status"], "SUCCEEDED")
        repeated_payment = self.finish_payment(customer_headers, attempt.get_json()["id"])
        self.assertEqual(repeated_payment.status_code, 200, repeated_payment.get_json())
        self.assertEqual(repeated_payment.get_json()["payment"]["status"], "SUCCEEDED")
        self.assertEqual(db.session.get(ServiceBooking, first_id).deposit_status, "PAID")
        confirmed = self.client.put(f"/api/bookings/{first_id}/decision", headers=staff_headers, json={
            "status": "CONFIRMED", "scheduled_at": requested.isoformat(), "duration_minutes": 60,
        })
        self.assertEqual(confirmed.status_code, 200, confirmed.get_json())
        self.assertEqual(confirmed.get_json()["staff_id"], 2)

        second = self.client.post("/api/bookings", headers=customer_headers, json=payload)
        self.assertEqual(second.status_code, 201, second.get_json())
        second_id = second.get_json()["id"]
        second_attempt = self.start_payment(customer_headers, "BOOKING_DEPOSIT", second_id)
        self.assertEqual(second_attempt.status_code, 201, second_attempt.get_json())
        self.assertEqual(self.finish_payment(customer_headers, second_attempt.get_json()["id"]).status_code, 200)
        overlap = self.client.put(f"/api/bookings/{second_id}/decision", headers=staff_headers, json={
            "status": "CONFIRMED", "scheduled_at": requested.isoformat(), "duration_minutes": 60,
        })
        self.assertEqual(overlap.status_code, 409, overlap.get_json())

        rows = self.client.get("/api/bookings", headers=staff_headers).get_json()
        self.assertEqual(rows[0]["id"], first_id)
        self.assertGreaterEqual(len(self.client.get("/api/notifications", headers=customer_headers).get_json()), 3)

    def test_paid_online_order_can_be_linked_to_free_installation_booking(self):
        customer_headers = self.headers(3, "customer")
        requested = datetime.now(timezone(timedelta(hours=8))).replace(second=0, microsecond=0) + timedelta(days=1)
        if requested.weekday() == 6:
            requested += timedelta(days=1)
        requested = requested.replace(hour=10, minute=0)

        order = self.client.post("/api/orders", headers=customer_headers, json={
            "order_type": "ONLINE", "items": [{"product_id": 1, "quantity": 1}],
        })
        self.assertEqual(order.status_code, 201, order.get_json())
        order_id = order.get_json()["id"]
        attempt = self.start_payment(customer_headers, "ORDER", order_id)
        self.assertEqual(attempt.status_code, 201, attempt.get_json())
        paid = self.finish_payment(customer_headers, attempt.get_json()["id"])
        self.assertEqual(paid.status_code, 200, paid.get_json())
        self.assertEqual(paid.get_json()["order"]["status"], "PROCESSING")

        booking = self.client.post("/api/bookings", headers=customer_headers, json={
            "customer_name": "Test Customer", "phone": "0123456789", "bike_model": "Honda RS150R",
            "service_type": "Installation", "description": "Install the part from my online order",
            "requested_at": requested.isoformat(), "order_id": order_id,
        })
        self.assertEqual(booking.status_code, 201, booking.get_json())
        self.assertEqual(float(booking.get_json()["deposit_amount"]), 0)
        self.assertEqual(booking.get_json()["deposit_status"], "NOT_REQUIRED")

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
