"""Bounded photo storage for inspected motorcycle parts."""
import base64
import binascii
from io import BytesIO
from uuid import uuid4

from flask import Response, abort
from PIL import Image, UnidentifiedImageError
from sqlalchemy.dialects import mysql

from .extensions import db


class PartPhoto(db.Model):
    __tablename__ = "part_photos"
    key = db.Column(db.String(32), primary_key=True)
    data = db.Column(db.LargeBinary().with_variant(mysql.MEDIUMBLOB(), "mysql"), nullable=False)
    public = db.Column(db.Boolean, nullable=False, default=False)


def store_photo(value, public=True):
    if not isinstance(value, str) or not value.startswith("data:image/jpeg;base64,"):
        raise ValueError("Choose a JPG, PNG or WebP photo")
    try:
        raw = base64.b64decode(value.split(",", 1)[1], validate=True)
        with Image.open(BytesIO(raw), formats=["JPEG"]) as image:
            if max(image.size) > 1400:
                raise ValueError
            output = BytesIO()
            image.convert("RGB").save(output, "JPEG", quality=86, optimize=True)
    except (OSError, ValueError, binascii.Error, Image.DecompressionBombError, UnidentifiedImageError) as exc:
        raise ValueError("Invalid photo. Choose another image.") from exc
    key = uuid4().hex
    db.session.add(PartPhoto(key=key, data=output.getvalue(), public=public))
    return f"/api/part-photos/{key}"


def photo_response(key):
    photo = db.session.get(PartPhoto, key)
    if not photo or not photo.public:
        abort(404)
    return Response(photo.data, mimetype="image/jpeg", headers={"X-Content-Type-Options":"nosniff"})
