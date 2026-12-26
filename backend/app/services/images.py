"""Product images uploaded from the admin panel, stored on disk under UPLOAD_DIR."""

import secrets
from pathlib import Path

from fastapi import HTTPException, UploadFile, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import settings
from app.models import Product

MAX_IMAGE_BYTES = 5 * 1024 * 1024
URL_PREFIX = "/api/uploads/products/"


def products_dir() -> Path:
    path = settings.upload_dir / "products"
    path.mkdir(parents=True, exist_ok=True)
    return path


def _extension(data: bytes) -> str | None:
    """Decide the type from the file's own bytes; the name and Content-Type
    come from the client and cannot be trusted."""
    if data.startswith(b"\xff\xd8\xff"):
        return ".jpg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return ".png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return ".webp"
    return None


def save_product_image(file: UploadFile) -> str:
    data = file.file.read(MAX_IMAGE_BYTES + 1)
    if len(data) > MAX_IMAGE_BYTES:
        raise HTTPException(status.HTTP_413_CONTENT_TOO_LARGE, "Image must be 5 MB or smaller")
    extension = _extension(data)
    if extension is None:
        raise HTTPException(status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, "Image must be a JPEG, PNG or WebP file")
    name = secrets.token_hex(16) + extension  # never reuse the client's file name
    (products_dir() / name).write_bytes(data)
    return URL_PREFIX + name


def delete_if_unused(db: Session, image_url: str | None) -> None:
    """Remove an uploaded file once no product points at it."""
    if not image_url or not image_url.startswith(URL_PREFIX):
        return
    if db.scalar(select(Product.id).where(Product.image_url == image_url).limit(1)):
        return
    name = Path(image_url).name  # the name alone, so a crafted URL cannot leave the folder
    (products_dir() / name).unlink(missing_ok=True)
