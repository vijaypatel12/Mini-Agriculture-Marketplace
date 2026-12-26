from datetime import timedelta, timezone

from fastapi import HTTPException, status
from sqlalchemy import delete, update
from sqlalchemy.orm import Session

from app.config import DELIVERY_DAYS
from app.models import (
    Cart,
    CartItem,
    Order,
    OrderItem,
    OrderStatus,
    OrderStatusHistory,
    Product,
    User,
    utcnow,
)
from app.services.cart import cart_lines, get_cart_items
from app.services.pricing import calculate_totals
from app.services.tracking import DEFAULT_DESCRIPTIONS

INDIA = timezone(timedelta(hours=5, minutes=30))

ALLOWED_TRANSITIONS = {
    OrderStatus.PENDING: {OrderStatus.CONFIRMED, OrderStatus.CANCELLED},
    OrderStatus.CONFIRMED: {OrderStatus.PROCESSING, OrderStatus.CANCELLED},
    OrderStatus.PROCESSING: {OrderStatus.SHIPPED, OrderStatus.CANCELLED},
    OrderStatus.SHIPPED: {OrderStatus.OUT_FOR_DELIVERY},
    OrderStatus.OUT_FOR_DELIVERY: {OrderStatus.DELIVERED},
    OrderStatus.DELIVERED: set(),
    OrderStatus.CANCELLED: set(),
}


def place_order(db: Session, user: User, shipping_address: str, shipping_details: dict | None = None) -> Order:
    """Turn the user's cart into an order, all in one transaction.

    The order keeps its own copy of the address, so it never changes afterwards."""
    # Write before reading: this takes the write lock, so a double-clicked
    # checkout waits here and then finds the cart already empty.
    db.execute(update(Cart).where(Cart.user_id == user.id).values(updated_at=utcnow()))

    items = get_cart_items(db, user)
    if not items:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Cart is empty")

    for item in items:
        result = db.execute(
            update(Product)
            .where(Product.id == item.product_id, Product.is_active, Product.stock >= item.quantity)
            .values(stock=Product.stock - item.quantity)
            .execution_options(synchronize_session=False)
        )
        if result.rowcount == 0:
            # Leaving without a commit undoes every stock change made above.
            if not item.product.is_active:
                raise HTTPException(status.HTTP_409_CONFLICT, f"{item.product.name} is no longer available")
            raise HTTPException(
                status.HTTP_409_CONFLICT,
                f"Not enough stock for {item.product.name}: "
                f"{item.product.stock} available, {item.quantity} requested",
            )

    lines = cart_lines(db, items)
    subtotal, gst, total = calculate_totals(lines)
    now = utcnow()
    order = Order(
        user_id=user.id,
        status=OrderStatus.PENDING,
        created_at=now,
        estimated_delivery=now.astimezone(INDIA).date() + timedelta(days=DELIVERY_DAYS),
        shipping_address=shipping_address,
        shipping_details=shipping_details,
        subtotal=subtotal,
        gst_amount=gst,
        total=total,
        items=[
            OrderItem(
                product_id=line.product_id,
                product_name=line.product_name,
                seller_id=line.seller_id,
                seller_name=line.seller_name,
                unit_price=line.unit_price,
                original_price=line.original_unit_price,
                offer_title=line.offer_title,
                quantity=line.quantity,
            )
            for line in lines
        ],
        history=[
            OrderStatusHistory(
                status=OrderStatus.PENDING,
                updated_at=now,
                description=DEFAULT_DESCRIPTIONS[OrderStatus.PENDING],
            )
        ],
    )
    db.add(order)
    db.execute(delete(CartItem).where(CartItem.id.in_([item.id for item in items])))
    db.commit()
    return order


def change_status(db: Session, order: Order, new_status: OrderStatus, description: str | None = None) -> Order:
    """Move an order to its next status and record it in the history. Commits."""
    old_status = order.status
    if new_status not in ALLOWED_TRANSITIONS[old_status]:
        raise HTTPException(
            status.HTTP_409_CONFLICT, f"Cannot change order status from {old_status} to {new_status}"
        )
    now = utcnow()
    values = {"status": new_status}
    if new_status == OrderStatus.SHIPPED:
        values["shipped_at"] = now
    elif new_status == OrderStatus.DELIVERED:
        values["delivered_at"] = now
    # Matching on the old status stops two simultaneous cancels restocking twice.
    result = db.execute(update(Order).where(Order.id == order.id, Order.status == old_status).values(values))
    if result.rowcount == 0:
        raise HTTPException(status.HTTP_409_CONFLICT, "Order was changed by someone else; reload and retry")

    if new_status == OrderStatus.CANCELLED:
        for item in order.items:
            db.execute(
                update(Product).where(Product.id == item.product_id).values(stock=Product.stock + item.quantity)
            )
    order.history.append(
        OrderStatusHistory(
            status=new_status, updated_at=now, description=description or DEFAULT_DESCRIPTIONS[new_status]
        )
    )
    db.commit()
    return order


def update_tracking(db: Session, order: Order, changes: dict) -> Order:
    """Apply an admin's changes: any of status, tracking_number and estimated_delivery."""
    description = changes.pop("description", None)
    new_status = changes.pop("status", None)
    if not changes and new_status is None:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Nothing to update")
    if changes and not ALLOWED_TRANSITIONS[order.status]:
        raise HTTPException(status.HTTP_409_CONFLICT, f"A {order.status} order can no longer be changed")
    estimate = changes.get("estimated_delivery")
    if estimate and estimate < order.created_at.astimezone(INDIA).date():
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Estimated delivery cannot be before the order date")

    for field, value in changes.items():
        setattr(order, field, value)
    if new_status is not None:
        return change_status(db, order, new_status, description)  # commits everything together
    db.commit()
    return order
