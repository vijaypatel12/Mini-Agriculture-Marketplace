from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select

from app.models import Order, OrderStatus, Role
from app.schemas import Id, OrderCreate, OrderOut, OrderStatusUpdate, OrderTracking
from app.security import CurrentUser, DbSession, require_admin
from app.services.addresses import address_snapshot, format_address, get_address_or_404
from app.services.orders import ALLOWED_TRANSITIONS, change_status, place_order
from app.services.pricing import Line, group_by_seller, total_discount
from app.services.tracking import LABELS, build_history, build_timeline

router = APIRouter(prefix="/api/orders", tags=["Orders"])

Skip = Annotated[int, Query(ge=0, le=1_000_000)]
Limit = Annotated[int, Query(ge=1, le=100)]


def order_response(order: Order) -> OrderOut:
    lines = [
        Line(
            product_id=item.product_id,
            product_name=item.product_name,
            seller_id=item.seller_id,
            seller_name=item.seller_name,
            unit_price=item.unit_price,
            quantity=item.quantity,
            original_unit_price=item.original_price,
            offer_title=item.offer_title,
            image_url=item.product.image_url if item.product else None,
        )
        for item in order.items
    ]
    return OrderOut(
        id=order.id,
        user_id=order.user_id,
        customer_name=order.user.name,
        customer_email=order.user.email,
        status=order.status,
        shipping_address=order.shipping_address,
        shipping_details=order.shipping_details,
        created_at=order.created_at,
        next_statuses=[s for s in OrderStatus if s in ALLOWED_TRANSITIONS[order.status]],
        tracking_number=order.tracking_number,
        estimated_delivery=order.estimated_delivery,
        shipped_at=order.shipped_at,
        delivered_at=order.delivered_at,
        sellers=group_by_seller(lines),
        discount=total_discount(lines),
        subtotal=order.subtotal,
        gst_amount=order.gst_amount,
        total=order.total,
    )


def tracking_response(order: Order) -> OrderTracking:
    return OrderTracking(
        **order_response(order).model_dump(),
        order_status=order.status,
        status_label=LABELS[order.status],
        timeline=build_timeline(order),
        history=build_history(order),
    )


def _own_order_or_404(db: DbSession, user: CurrentUser, order_id: int) -> Order:
    order = db.get(Order, order_id)
    # Someone else's order looks the same as a missing one.
    if order is None or (order.user_id != user.id and user.role != Role.ADMIN):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Order not found")
    return order


@router.post("", response_model=OrderOut, status_code=status.HTTP_201_CREATED)
def create_order(data: OrderCreate, user: CurrentUser, db: DbSession):
    """Order everything in the cart. Prices and GST come from the database."""
    if data.address_id is None:
        return order_response(place_order(db, user, data.shipping_address))
    details = address_snapshot(get_address_or_404(db, user, data.address_id))
    return order_response(place_order(db, user, format_address(details), details))


@router.get("/my-orders", response_model=list[OrderOut])
@router.get("", response_model=list[OrderOut])
def my_orders(user: CurrentUser, db: DbSession, skip: Skip = 0, limit: Limit = 50):
    query = select(Order).where(Order.user_id == user.id).order_by(Order.id.desc()).offset(skip).limit(limit)
    return [order_response(order) for order in db.scalars(query)]


@router.get("/all", response_model=list[OrderOut], dependencies=[Depends(require_admin)])
def all_orders(
    db: DbSession,
    order_status: Annotated[OrderStatus | None, Query(alias="status")] = None,
    skip: Skip = 0,
    limit: Limit = 50,
):
    """Admin: every customer's orders."""
    query = select(Order).order_by(Order.id.desc()).offset(skip).limit(limit)
    if order_status:
        query = query.where(Order.status == order_status)
    return [order_response(order) for order in db.scalars(query)]


@router.get("/{order_id}", response_model=OrderOut)
def get_order(order_id: Id, user: CurrentUser, db: DbSession):
    return order_response(_own_order_or_404(db, user, order_id))


@router.get("/{order_id}/tracking", response_model=OrderTracking)
def track_order(order_id: Id, user: CurrentUser, db: DbSession):
    """The order with its timeline and status history. Customers see only their own orders."""
    return tracking_response(_own_order_or_404(db, user, order_id))


@router.patch("/{order_id}/status", response_model=OrderOut, dependencies=[Depends(require_admin)])
def update_order_status(order_id: Id, data: OrderStatusUpdate, db: DbSession):
    """Admin: pending → confirmed → processing → shipped → out_for_delivery → delivered.
    Cancelling is allowed before shipping and returns the items to stock."""
    order = db.get(Order, order_id)
    if order is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Order not found")
    return order_response(change_status(db, order, data.status))
