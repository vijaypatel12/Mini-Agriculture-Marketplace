from collections.abc import Iterable

from sqlalchemy import select
from sqlalchemy.orm import Session

from decimal import Decimal

from app.models import Cart, CartItem, User
from app.services.offers import active_offers, best_offer
from app.services.pricing import Line


def get_cart_items(db: Session, user: User) -> list[CartItem]:
    query = select(CartItem).join(Cart).where(Cart.user_id == user.id).order_by(CartItem.id)
    return list(db.scalars(query))


def cart_lines(db: Session, items: Iterable[CartItem]) -> list[Line]:
    """Build price lines from the database: current prices, less the best offer
    each product qualifies for right now."""
    items = list(items)
    offers = active_offers(db)
    # Minimum-order offers are judged on the cart's value before any discount.
    order_amount = sum((item.product.price * item.quantity for item in items), Decimal(0))
    lines = []
    for item in items:
        product = item.product
        applied = best_offer(product, offers, order_amount)
        offer, discount = applied or (None, Decimal(0))
        lines.append(
            Line(
                product_id=item.product_id,
                product_name=product.name,
                seller_id=product.seller_id,
                seller_name=product.seller.name,
                unit_price=product.price - discount,
                quantity=item.quantity,
                available_stock=product.stock,
                original_unit_price=product.price if offer else None,
                offer_title=offer.title if offer else None,
                image_url=product.image_url,
            )
        )
    return lines
