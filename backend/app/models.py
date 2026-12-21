"""Shared models. Each module owner adds their own models in their own
module folder (or appends here after telling the group)."""
from .extensions import db
from sqlalchemy.sql import func
from sqlalchemy.dialects import mysql


class Role(db.Model):
    __tablename__ = "roles"
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(20), unique=True, nullable=False)


class User(db.Model):
    __tablename__ = "users"
    id = db.Column(db.Integer, primary_key=True)
    role_id = db.Column(db.Integer, db.ForeignKey("roles.id"), nullable=False)
    full_name = db.Column(db.String(100), nullable=False)
    email = db.Column(db.String(120), unique=True, nullable=False)
    phone = db.Column(db.String(20))
    password_hash = db.Column(db.String(255), nullable=False)
    is_active = db.Column(db.Boolean, nullable=False, default=True)
    created_at = db.Column(db.DateTime, nullable=False, server_default=func.now())
    updated_at = db.Column(
        db.DateTime,
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )

    role = db.relationship("Role")

    def to_dict(self):
        return {
            "id": self.id,
            "role_id": self.role_id,
            "full_name": self.full_name,
            "email": self.email,
            "phone": self.phone,
            "role": self.role.name,
            "is_active": self.is_active,
            "created_at": self.created_at.isoformat(sep=" ", timespec="seconds") if self.created_at else None,
            "updated_at": self.updated_at.isoformat(sep=" ", timespec="seconds") if self.updated_at else None,
        }


class CustomerAddress(db.Model):
    __tablename__ = "customer_addresses"
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(mysql.INTEGER(unsigned=True), db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    label = db.Column(db.String(40), nullable=False, default="Home")
    recipient_name = db.Column(db.String(100), nullable=False)
    phone = db.Column(db.String(20), nullable=False)
    address_line = db.Column(db.String(255), nullable=False)
    city = db.Column(db.String(80), nullable=False)
    state = db.Column(db.String(80), nullable=False)
    postcode = db.Column(db.String(12), nullable=False)
    is_default = db.Column(db.Boolean, nullable=False, default=False)
    created_at = db.Column(db.DateTime, nullable=False, server_default=func.now())


class LoyaltyTransaction(db.Model):
    __tablename__ = "loyalty_transactions"
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(mysql.INTEGER(unsigned=True), db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    points = db.Column(db.Integer, nullable=False)
    reason = db.Column(db.String(120), nullable=False)
    reference = db.Column(db.String(80), unique=True)
    created_at = db.Column(db.DateTime, nullable=False, server_default=func.now())


# Module 2: shared inventory and compatibility tables.


class Category(db.Model):
    __tablename__ = "categories"
    id = db.Column(mysql.INTEGER(unsigned=True), primary_key=True)
    name = db.Column(db.String(80), unique=True, nullable=False)
    description = db.Column(db.String(255))


class Supplier(db.Model):
    __tablename__ = "suppliers"
    id = db.Column(mysql.INTEGER(unsigned=True), primary_key=True)
    name = db.Column(db.String(120), nullable=False)
    contact_person = db.Column(db.String(100))
    phone = db.Column(db.String(20))
    email = db.Column(db.String(120))
    address = db.Column(db.String(255))
    lead_time_days = db.Column(mysql.SMALLINT(unsigned=True), nullable=False, default=3)
    is_active = db.Column(db.Boolean, nullable=False, default=True)


class Product(db.Model):
    @property
    def current_price(self):
        return self.promo_price if self.promo_price is not None and 0 < self.promo_price < self.selling_price else self.selling_price

    __tablename__ = "products"
    id = db.Column(mysql.INTEGER(unsigned=True), primary_key=True)
    sku = db.Column(db.String(40), unique=True, nullable=False)
    name = db.Column(db.String(150), nullable=False)
    description = db.Column(db.Text)
    category_id = db.Column(mysql.INTEGER(unsigned=True), db.ForeignKey("categories.id"), nullable=False)
    supplier_id = db.Column(mysql.INTEGER(unsigned=True), db.ForeignKey("suppliers.id"))
    cost_price = db.Column(db.Numeric(10, 2), nullable=False, default=0)
    selling_price = db.Column(db.Numeric(10, 2), nullable=False)
    stock_qty = db.Column(db.Integer, nullable=False, default=0)
    reorder_level = db.Column(db.Integer, nullable=False, default=5)
    image_url = db.Column(db.String(255))
    catalog_source = db.Column(db.String(80))
    variant_options = db.Column(db.JSON, nullable=False, default=dict)
    variant_group = db.Column(db.String(80), index=True)
    variant_label = db.Column(db.String(100))
    is_featured = db.Column(db.Boolean, nullable=False, default=False)
    is_new_arrival = db.Column(db.Boolean, nullable=False, default=False)
    promo_price = db.Column(db.Numeric(10, 2))
    is_active = db.Column(db.Boolean, nullable=False, default=True)
    created_at = db.Column(db.DateTime, nullable=False, server_default=func.now())
    updated_at = db.Column(db.DateTime, nullable=False, server_default=func.now(), onupdate=func.now())


class MotorcycleModel(db.Model):
    __tablename__ = "motorcycle_models"
    id = db.Column(mysql.INTEGER(unsigned=True), primary_key=True)
    brand = db.Column(db.String(40), nullable=False)
    model = db.Column(db.String(60), nullable=False)
    engine_cc = db.Column(mysql.SMALLINT(unsigned=True))
    year_from = db.Column(mysql.SMALLINT(unsigned=True))
    year_to = db.Column(mysql.SMALLINT(unsigned=True))


class ProductCompatibility(db.Model):
    __tablename__ = "product_compatibility"
    product_id = db.Column(mysql.INTEGER(unsigned=True), db.ForeignKey("products.id", ondelete="CASCADE"), primary_key=True)
    motorcycle_model_id = db.Column(mysql.INTEGER(unsigned=True), db.ForeignKey("motorcycle_models.id", ondelete="CASCADE"), primary_key=True)


class StockMovement(db.Model):
    __tablename__ = "stock_movements"
    id = db.Column(mysql.INTEGER(unsigned=True), primary_key=True)
    product_id = db.Column(mysql.INTEGER(unsigned=True), db.ForeignKey("products.id"), nullable=False)
    user_id = db.Column(mysql.INTEGER(unsigned=True), db.ForeignKey("users.id", ondelete="SET NULL"))
    movement_type = db.Column(mysql.ENUM("IN", "OUT", "ADJUST"), nullable=False)
    quantity = db.Column(db.Integer, nullable=False)
    reference = db.Column(db.String(60))
    note = db.Column(db.String(255))
    created_at = db.Column(db.DateTime, nullable=False, server_default=func.now())


class MonthlySalesTarget(db.Model):
    __tablename__ = "monthly_sales_targets"
    target_month = db.Column(db.Date, primary_key=True)
    amount = db.Column(db.Numeric(14, 2), nullable=False)


class SalesOrder(db.Model):
    __tablename__ = "orders"
    id = db.Column(mysql.INTEGER(unsigned=True), primary_key=True)
    customer_id = db.Column(mysql.INTEGER(unsigned=True), db.ForeignKey("users.id", ondelete="SET NULL"))
    staff_id = db.Column(mysql.INTEGER(unsigned=True), db.ForeignKey("users.id", ondelete="SET NULL"))
    order_type = db.Column(mysql.ENUM("POS", "ONLINE"), nullable=False)
    status = db.Column(mysql.ENUM("PENDING", "PAID", "PROCESSING", "READY_FOR_PICKUP", "SHIPPED", "DELIVERED", "COMPLETED", "CANCELLED"), nullable=False, default="PENDING")
    payment_method = db.Column(db.String(30))
    delivery_method = db.Column(db.String(20), nullable=False, default="PICKUP")
    shipping_address = db.Column(db.Text)
    shipping_phone = db.Column(db.String(20))
    tracking_number = db.Column(db.String(100))
    shipped_at = db.Column(db.DateTime)
    delivered_at = db.Column(db.DateTime)
    redeemed_points = db.Column(mysql.INTEGER(unsigned=True), nullable=False, default=0)
    total_amount = db.Column(db.Numeric(10, 2), nullable=False, default=0)
    created_at = db.Column(db.DateTime, nullable=False, server_default=func.now())


class OrderItem(db.Model):
    __tablename__ = "order_items"
    id = db.Column(mysql.INTEGER(unsigned=True), primary_key=True)
    order_id = db.Column(mysql.INTEGER(unsigned=True), db.ForeignKey("orders.id", ondelete="CASCADE"), nullable=False)
    product_id = db.Column(mysql.INTEGER(unsigned=True), db.ForeignKey("products.id"), nullable=False)
    quantity = db.Column(db.Integer, nullable=False)
    unit_price = db.Column(db.Numeric(10, 2), nullable=False)
    unit_cost = db.Column(db.Numeric(10, 2), nullable=False, default=0)
    selected_options = db.Column(db.JSON, nullable=False, default=dict)


class ServiceBooking(db.Model):
    __tablename__ = "service_bookings"
    id = db.Column(mysql.INTEGER(unsigned=True), primary_key=True)
    customer_id = db.Column(mysql.INTEGER(unsigned=True), db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    staff_id = db.Column(mysql.INTEGER(unsigned=True), db.ForeignKey("users.id", ondelete="SET NULL"))
    order_id = db.Column(mysql.INTEGER(unsigned=True), db.ForeignKey("orders.id", ondelete="SET NULL"))
    customer_name = db.Column(db.String(100), nullable=False)
    phone = db.Column(db.String(20), nullable=False)
    bike_model = db.Column(db.String(100), nullable=False)
    bike_year = db.Column(mysql.SMALLINT(unsigned=True))
    registration_no = db.Column(db.String(20))
    service_type = db.Column(db.String(80), nullable=False)
    description = db.Column(db.String(1000), nullable=False)
    requested_at = db.Column(db.DateTime, nullable=False)
    scheduled_at = db.Column(db.DateTime)
    duration_minutes = db.Column(db.Integer)
    status = db.Column(mysql.ENUM("PENDING", "CONFIRMED", "REJECTED", "CANCELLED", "COMPLETED"), nullable=False, default="PENDING")
    deposit_amount = db.Column(db.Numeric(8, 2), nullable=False, default=0)
    deposit_status = db.Column(db.String(20), nullable=False, default="NOT_REQUIRED")
    created_at = db.Column(db.DateTime, nullable=False, server_default=func.now())


# Module-specific tables. create_all() creates these when absent; it never drops
# or rewrites the existing shared MySQL tables.
class AuditLog(db.Model):
    __tablename__ = "audit_logs"
    id = db.Column(mysql.INTEGER(unsigned=True), primary_key=True)
    user_id = db.Column(mysql.INTEGER(unsigned=True), db.ForeignKey("users.id", ondelete="SET NULL"))
    action = db.Column(db.String(20), nullable=False)
    entity = db.Column(db.String(80), nullable=False)
    entity_id = db.Column(mysql.INTEGER(unsigned=True))
    detail = db.Column(db.String(500))
    created_at = db.Column(db.DateTime, nullable=False, server_default=func.now())


class Notification(db.Model):
    __tablename__ = "notifications"
    id = db.Column(mysql.INTEGER(unsigned=True), primary_key=True)
    user_id = db.Column(mysql.INTEGER(unsigned=True), db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    category = db.Column(db.String(24), nullable=False)
    title = db.Column(db.String(140), nullable=False)
    message = db.Column(db.String(500), nullable=False)
    entity_type = db.Column(db.String(40))
    entity_id = db.Column(mysql.INTEGER(unsigned=True))
    link = db.Column(db.String(255))
    read_at = db.Column(db.DateTime)
    created_at = db.Column(db.DateTime, nullable=False, server_default=func.now())


class ReturnRequest(db.Model):
    __tablename__ = "return_requests"
    id = db.Column(mysql.INTEGER(unsigned=True), primary_key=True)
    order_id = db.Column(mysql.INTEGER(unsigned=True), db.ForeignKey("orders.id", ondelete="CASCADE"), nullable=False)
    order_item_id = db.Column(mysql.INTEGER(unsigned=True), db.ForeignKey("order_items.id", ondelete="CASCADE"), nullable=False)
    customer_id = db.Column(mysql.INTEGER(unsigned=True), db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    reviewed_by = db.Column(mysql.INTEGER(unsigned=True), db.ForeignKey("users.id", ondelete="SET NULL"))
    quantity = db.Column(mysql.INTEGER(unsigned=True), nullable=False)
    reason = db.Column(db.String(80), nullable=False)
    description = db.Column(db.String(1000), nullable=False)
    evidence_url = db.Column(db.String(500))
    status = db.Column(mysql.ENUM("REQUESTED", "APPROVED", "REJECTED", "REFUNDED"), nullable=False, default="REQUESTED")
    refund_amount = db.Column(db.Numeric(10, 2), nullable=False, default=0)
    staff_note = db.Column(db.String(500))
    created_at = db.Column(db.DateTime, nullable=False, server_default=func.now())
    reviewed_at = db.Column(db.DateTime)
    refunded_at = db.Column(db.DateTime)


class EInvoice(db.Model):
    __tablename__ = "e_invoices"
    id = db.Column(mysql.INTEGER(unsigned=True), primary_key=True)
    order_id = db.Column(mysql.INTEGER(unsigned=True), db.ForeignKey("orders.id"), nullable=False, unique=True)
    invoice_no = db.Column(db.String(40), nullable=False, unique=True)
    buyer_name = db.Column(db.String(120), nullable=False)
    buyer_tin = db.Column(db.String(30), nullable=False, default="EI00000000010")
    total_excl_tax = db.Column(db.Numeric(10, 2), nullable=False)
    tax_amount = db.Column(db.Numeric(10, 2), nullable=False, default=0)
    total_incl_tax = db.Column(db.Numeric(10, 2), nullable=False)
    status = db.Column(db.String(40), nullable=False, default="VALID (sandbox)")
    issued_at = db.Column(db.DateTime, nullable=False, server_default=func.now())


class FAQ(db.Model):
    __tablename__ = "faqs"
    id = db.Column(mysql.INTEGER(unsigned=True), primary_key=True)
    question = db.Column(db.String(255), nullable=False)
    answer = db.Column(db.Text, nullable=False)
    is_active = db.Column(db.Boolean, nullable=False, default=True)
    created_at = db.Column(db.DateTime, nullable=False, server_default=func.now())


class ChatLog(db.Model):
    __tablename__ = "chat_logs"
    id = db.Column(mysql.INTEGER(unsigned=True), primary_key=True)
    user_id = db.Column(mysql.INTEGER(unsigned=True), db.ForeignKey("users.id", ondelete="SET NULL"))
    motorcycle_model_id = db.Column(mysql.INTEGER(unsigned=True), db.ForeignKey("motorcycle_models.id", ondelete="SET NULL"))
    question = db.Column(db.String(1000), nullable=False)
    response_text = db.Column(db.Text)
    recommended_product_ids = db.Column(db.JSON, nullable=False, default=list)
    flagged_wrong = db.Column(db.Boolean, nullable=False, default=False)
    created_at = db.Column(db.DateTime, nullable=False, server_default=func.now())


class TradeIn(db.Model):
    __tablename__ = "trade_ins"
    id = db.Column(mysql.INTEGER(unsigned=True), primary_key=True)
    product_desc = db.Column(db.String(255), nullable=False)
    photo_url = db.Column(db.String(255))
    listing_id = db.Column(mysql.INTEGER(unsigned=True))
    public_notes = db.Column(db.String(500))
    material = db.Column(db.String(60), nullable=False)
    weight_kg = db.Column(db.Numeric(10, 2), nullable=False)
    customer_id = db.Column(mysql.INTEGER(unsigned=True), db.ForeignKey("users.id", ondelete="SET NULL"))
    item_condition = db.Column(db.String(30), nullable=False, default="UNKNOWN")
    status = db.Column(db.String(30), nullable=False, default="ASSESSED")
    resale_price = db.Column(db.Numeric(10, 2))
    points_awarded = db.Column(db.Integer, nullable=False, default=0)
    inspection_notes = db.Column(db.String(1000))
    created_at = db.Column(db.Date, nullable=False, server_default=func.current_date())


class BatchOrder(db.Model):
    __tablename__ = "batch_orders"
    id = db.Column(mysql.INTEGER(unsigned=True), primary_key=True)
    supplier_id = db.Column(mysql.INTEGER(unsigned=True), db.ForeignKey("suppliers.id", ondelete="SET NULL"))
    product_ids = db.Column(db.JSON, nullable=False, default=list)
    separate_trips = db.Column(db.Integer, nullable=False, default=0)
    batched_trips = db.Column(db.Integer, nullable=False, default=1)
    status = db.Column(mysql.ENUM("SUGGESTED", "APPROVED", "REJECTED"), nullable=False, default="SUGGESTED")
    created_at = db.Column(db.DateTime, nullable=False, server_default=func.now())


class EmissionFactor(db.Model):
    __tablename__ = "emission_factors"
    id = db.Column(mysql.INTEGER(unsigned=True), primary_key=True)
    name = db.Column(db.String(120), nullable=False)
    unit = db.Column(db.String(40), nullable=False)
    value = db.Column(db.Numeric(10, 3), nullable=False)
    source = db.Column(db.String(255))


class ReplacementInspection(db.Model):
    __tablename__ = "replacement_inspections"
    booking_id = db.Column(mysql.INTEGER(unsigned=True), db.ForeignKey("service_bookings.id"), primary_key=True, autoincrement=False)
    order_item_id = db.Column(mysql.INTEGER(unsigned=True), db.ForeignKey("order_items.id"), nullable=False, index=True)
    part_name = db.Column(db.String(150), nullable=False)
    outcome = db.Column(db.String(20))
    notes = db.Column(db.String(1000))
    points = db.Column(db.Integer, nullable=False, default=0)
    listing_id = db.Column(mysql.INTEGER(unsigned=True), db.ForeignKey("products.id"), unique=True)


class CustomerPasswordReset(db.Model):
    __tablename__ = "customer_password_resets"
    user_id = db.Column(mysql.INTEGER(unsigned=True), db.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True, autoincrement=False)
    token_digest = db.Column(db.String(64), unique=True)
    credential_digest = db.Column(db.String(64))
    requested_at = db.Column(db.DateTime, nullable=False)
    expires_at = db.Column(db.DateTime, nullable=False)
    session_version = db.Column(db.Integer, nullable=False, default=0)

class CustomerEmailVerification(db.Model):
    """Present only for customers who signed up with email and still have to confirm it."""
    __tablename__ = "customer_email_verifications"
    user_id = db.Column(mysql.INTEGER(unsigned=True), db.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True, autoincrement=False)
    token_digest = db.Column(db.String(64), unique=True, nullable=False)
    requested_at = db.Column(db.DateTime, nullable=False)
    expires_at = db.Column(db.DateTime, nullable=False)


class OAuthIdentity(db.Model):
    __tablename__ = "oauth_identities"
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(mysql.INTEGER(unsigned=True), db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    provider = db.Column(db.String(30), nullable=False)
    subject = db.Column(db.String(255), nullable=False)
    created_at = db.Column(db.DateTime, nullable=False, server_default=func.now())

    __table_args__ = (
        db.UniqueConstraint("provider", "subject", name="uq_oauth_provider_subject"),
        db.UniqueConstraint("user_id", "provider", name="uq_oauth_user_provider"),
    )
    user = db.relationship("User", backref=db.backref("oauth_identities", cascade="all, delete-orphan"))


# Module 2: shared inventory and compatibility tables.
