"""Create the first manager account; password entry is hidden from shell history."""
from getpass import getpass
import sys
import re

from werkzeug.security import generate_password_hash

from app import create_app
from app.extensions import db
from app.models import Role, User

if len(sys.argv) != 3:
    sys.exit('Usage: python seed_admin.py <email> "<full name>"')

email, full_name = sys.argv[1].strip().lower(), sys.argv[2].strip()
if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email) or not full_name:
    sys.exit("Enter a valid email and non-empty full name")
password = getpass("New manager password (8-128 characters): ")
confirmation = getpass("Confirm password: ")
if not 8 <= len(password) <= 128 or password != confirmation:
    sys.exit("Passwords must match and be 8-128 characters")

app = create_app()
with app.app_context():
    role = Role.query.filter(Role.name.in_(["manager", "admin"])).order_by(Role.id).first()
    if role is None:
        sys.exit("Roles not found - import database/seed.sql first")
    if User.query.filter_by(email=email).first():
        sys.exit("A user with that email already exists")
    db.session.add(User(role_id=role.id, full_name=full_name, email=email,
                        password_hash=generate_password_hash(password)))
    db.session.commit()
    print(f"Manager created: {email}")
