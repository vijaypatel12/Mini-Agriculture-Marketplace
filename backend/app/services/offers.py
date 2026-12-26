"""Which offers are running, and what they take off a product's price.

Every discounted price in the API comes from here; nothing a client sends is used.
"""

from collections.abc import Iterable
from decimal import ROUND_HALF_UP, Decimal

from sqlalchemy import false, or_, select, true
from sqlalchemy.orm import Session

from app.models import DiscountType, Offer, Product, utcnow
from app.schemas import ProductOffer


def active_offers(db: Session) -> list[Offer]:
    """Offers that are switched on and inside their dates right now, soonest to end first."""
    now = utcnow()
    query = (
        select(Offer)
        .where(Offer.is_active, Offer.start_date <= now, Offer.end_date > now)
        .order_by(Offer.end_date, Offer.id)
    )
    return list(db.scalars(query))


def covered_by(offers: Iterable[Offer]):
    """SQL condition: products that at least one of these offers targets."""
    conditions = []
    for offer in offers:
        if offer.product_id is not None:
            conditions.append(Product.id == offer.product_id)
        elif offer.category_id is not None:
            conditions.append(Product.category_id == offer.category_id)
        else:
            return true()  # a store-wide offer covers everything
    return or_(*conditions) if conditions else false()


def _applies_to(offer: Offer, product: Product) -> bool:
    if offer.product_id is not None:
        return offer.product_id == product.id
    if offer.category_id is not None:
        return offer.category_id == product.category_id
    return True


def unit_discount(offer: Offer, price: Decimal) -> Decimal:
    """Rupees the offer takes off one unit at this price; 0 if it cannot be used."""
    if offer.discount_type == DiscountType.PERCENTAGE:
        discount = (price * offer.discount_value / 100).quantize(Decimal("0.01"), ROUND_HALF_UP)
        if offer.maximum_discount is not None:
            discount = min(discount, offer.maximum_discount)
    else:
        discount = offer.discount_value
    # A fixed discount as large as the price would make the product free: skip it.
    return discount if 0 < discount < price else Decimal(0)


def best_offer(
    product: Product, offers: Iterable[Offer], order_amount: Decimal | None = None
) -> tuple[Offer, Decimal] | None:
    """The offer giving the largest discount on this product, with that discount
    per unit. Offers do not stack. With `order_amount` (the cart's value before
    discounts), offers whose minimum order amount is not reached are left out."""
    best = None
    for offer in offers:
        if not _applies_to(offer, product):
            continue
        if order_amount is not None and order_amount < offer.minimum_order_amount:
            continue
        discount = unit_discount(offer, product.price)
        if discount > 0 and (best is None or discount > best[1]):
            best = (offer, discount)
    return best


def attach_offers(products: list[Product], offers: list[Offer]) -> list[Product]:
    """Set `product.offer` for the storefront. A minimum order amount is not
    checked here (there is no cart yet); it is passed along for display."""
    for product in products:
        applied = best_offer(product, offers)
        if applied is None:
            product.offer = None
            continue
        offer, discount = applied
        percent = int((discount * 100 / product.price).quantize(Decimal(1), ROUND_HALF_UP))
        product.offer = ProductOffer(
            id=offer.id,
            title=offer.title,
            discount_type=offer.discount_type,
            discount_value=offer.discount_value,
            discounted_price=product.price - discount,
            discount_amount=discount,
            discount_percent=max(percent, 1),
            minimum_order_amount=offer.minimum_order_amount,
            end_date=offer.end_date,
        )
    return products
