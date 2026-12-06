"""Reset the password for an existing manager in the configured database."""
from getpass import getpass

from werkzeug.security import generate_password_hash

from app import create_app
from app.extensions import db
from app.models import AuditLog, User


email = input("Existing manager email: ").strip().lower()
password = getpass("New password (12-128 characters; input hidden): ")
confirmation = getpass("Confirm new password: ")

if not 12 <= len(password) <= 128 or password != confirmation:
    raise SystemExit("Passwords must match and be 12-128 characters.")

app = create_app()
with app.app_context():
    user = User.query.filter_by(email=email).first()
    if user is None or user.role.name not in {"manager", "admin"}:
        raise SystemExit("No manager found for that email; nothing was changed.")
    if not user.is_active:
        raise SystemExit("That administrator is disabled; nothing was changed.")

    user.password_hash = generate_password_hash(password)
    db.session.add(AuditLog(
        user_id=user.id,
        action="RESET_PASSWORD",
        entity="users",
        entity_id=user.id,
        detail="Manager password reset using local maintenance script",
    ))
    db.session.commit()
    print("Manager password updated. Sign in with that email and your new password.")
