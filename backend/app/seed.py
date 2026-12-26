"""Insert sample data and the admin account: python -m app.seed

Safe to run again: anything that already exists is left alone.
"""

import secrets
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import settings
from app.database import SessionLocal
from app.init_db import init_db
from app.models import Category, Product, Role, Seller, User
from app.security import hash_password

PRODUCTS = [
    # name, description, category, seller, price, stock
    ("Wheat Seeds", "Wheat seeds for sowing", "Seeds", "Seller A", Decimal(500), 10),
    ("Urea Fertilizer", "Nitrogen fertilizer for crops", "Fertilizers", "Seller B", Decimal(300), 5),
    ("Mustard Seeds", "Mustard seeds for sowing", "Seeds", "Seller A", Decimal(700), 0),
]


def _get_or_create(db: Session, model, name: str):
    record = db.scalar(select(model).where(model.name == name))
    if record is None:
        record = model(name=name)
        db.add(record)
        db.flush()
    return record


def seed(db: Session) -> None:
    for name, description, category_name, seller_name, price, stock in PRODUCTS:
        category = _get_or_create(db, Category, category_name)
        seller = _get_or_create(db, Seller, seller_name)
        if not db.scalar(select(Product.id).where(Product.name == name, Product.seller_id == seller.id)):
            db.add(
                Product(
                    name=name,
                    description=description,
                    price=price,
                    stock=stock,
                    category_id=category.id,
                    seller_id=seller.id,
                )
            )

    email = settings.admin_email.lower()
    password = settings.admin_password or secrets.token_urlsafe(12)
    create_admin = not db.scalar(select(User.id).where(User.email == email))
    if create_admin:
        db.add(User(name="Admin", email=email, password_hash=hash_password(password), role=Role.ADMIN))
    db.commit()

    if create_admin:
        print(f"Admin created: {email}")
        if not settings.admin_password:
            print(f"Generated admin password (shown only once): {password}")


if __name__ == "__main__":
    init_db()
    with SessionLocal() as session:
        seed(session)
    print("Seed complete")
