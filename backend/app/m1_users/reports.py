"""Customer reports, boss replies and customer delivery receipts."""
from email.message import EmailMessage
from smtplib import SMTPException

from flask import jsonify, request, current_app
from flask_jwt_extended import get_jwt
from sqlalchemy.dialects.mysql import INTEGER

from . import bp
from .recovery import mail_settings, mail_client
from ..extensions import db, limiter
from ..models import User
from ..utils import current_user_id, notify_roles, notify_user, role_required, record_audit, to_dict

ACK = "Thank you for contacting X-One Motorsport. We received your report and will review it. We’ll notify you when there’s an update."
STATES = ("Received", "In progress", "Resolved")


class Report(db.Model):
    __tablename__ = "customer_reports"
    id = db.Column(INTEGER(unsigned=True), primary_key=True)
    customer_id = db.Column(INTEGER(unsigned=True), db.ForeignKey("users.id"), nullable=False)
    customer = db.relationship(User, lazy="joined")
    subject = db.Column(db.String(120), nullable=False)
    details = db.Column(db.Text, nullable=False)
    status = db.Column(db.String(20), nullable=False, default=STATES[0])
    created_at = db.Column(db.DateTime, server_default=db.func.now())
    updates = db.relationship("ReportUpdate", order_by="ReportUpdate.id", lazy="selectin")


class ReportUpdate(db.Model):
    __tablename__ = "report_updates"
    id = db.Column(INTEGER(unsigned=True), primary_key=True)
    report_id = db.Column(INTEGER(unsigned=True), db.ForeignKey("customer_reports.id"), nullable=False)
    status = db.Column(db.String(20), nullable=False)
    message = db.Column(db.Text, nullable=False)
    email_state = db.Column(db.String(12), nullable=False, default="Pending")
    created_at = db.Column(db.DateTime, server_default=db.func.now())


def email_update(update, address, acknowledgement):
    settings, port, mode, origin = mail_settings()
    mail = EmailMessage()
    mail["From"] = settings["SMTP_FROM"]
    mail["To"] = address
    mail["Subject"] = f"X-One Motorsport | Report #{update.report_id} | {update.status}"
    # Keep private complaint details and conversation text behind login.
    body = ACK if acknowledgement else "Your report has an update. Sign in to read the latest message."
    mail.set_content(f"{body}\n\nStatus: {update.status}\n{origin}/#/shop/reports?id={update.report_id}")
    with mail_client(settings, port, mode) as client:
        client.login(settings["SMTP_USERNAME"], settings["SMTP_PASSWORD"])
        client.send_message(mail)


def post_update(report, text, first=False):
    rid = report.id
    event = ReportUpdate(report_id=rid, status=report.status, message=text)
    db.session.add(event)
    notify_user(report.customer_id, "support", f"Report #{rid} · {report.status}", text,
                entity_type="report", entity_id=rid, link=f"/shop/reports?id={rid}")
    if first:
        notify_roles("boss", "support", f"New customer report #{rid}", report.subject,
                     entity_type="report", entity_id=rid, link=f"/admin/reports?id={rid}")
    record_audit("CREATE" if first else "UPDATE", "customer_reports", rid, report.status)
    address = report.customer.email
    db.session.commit()
    try:
        email_update(event, address, first)
        event.email_state = "Sent"
    except (OSError, SMTPException, ValueError):
        current_app.logger.warning("Report email unavailable for report %s", rid)
        event.email_state = "Failed"
    db.session.commit()
    return jsonify(id=rid, email_state=event.email_state), 201


@bp.get("/reports")
@role_required("customer", "boss")
def list_reports():
    query = Report.query
    if get_jwt()["role"] == "customer":
        query = query.filter_by(customer_id=current_user_id())
    return jsonify([dict(to_dict(row), customer_name=row.customer.full_name,
                         updates=[to_dict(event) for event in row.updates])
                    for row in query.order_by(Report.id.desc())])


def field(data, name):
    return data[name].strip() if isinstance(data.get(name), str) else ""


@bp.post("/reports")
@limiter.limit("5 per minute")
@role_required("customer")
def submit_report():
    data = request.get_json(silent=True) or {}
    subject, details = field(data, "subject"), field(data, "details")
    if not 1 <= len(subject) <= 120 or not 1 <= len(details) <= 2000:
        return jsonify(error="Enter a subject and a description of up to 2,000 characters."), 400
    row = Report(customer_id=current_user_id(), subject=subject, details=details)
    db.session.add(row)
    db.session.flush()
    return post_update(row, ACK, True)


@bp.post("/reports/<int:rid>/updates")
@role_required("boss")
def answer_report(rid):
    data = request.get_json(silent=True) or {}
    row = Report.query.options(db.lazyload(Report.customer)).filter_by(id=rid).with_for_update().first_or_404()
    status = data.get("status", row.status)
    message = field(data, "message")
    if status not in STATES or len(message) > 2000 or (not message and status == row.status):
        return jsonify(error="Change the status or enter a reply of up to 2,000 characters."), 400
    row.status = status
    return post_update(row, message or f"Your report is now marked {status}.")
