"""Turns an order's saved status and history into the timeline customers see."""

from app.models import Order, OrderStatus
from app.schemas import StatusHistoryOut, TrackingStep

STEPS = [
    OrderStatus.PENDING,
    OrderStatus.CONFIRMED,
    OrderStatus.PROCESSING,
    OrderStatus.SHIPPED,
    OrderStatus.OUT_FOR_DELIVERY,
    OrderStatus.DELIVERED,
]

LABELS = {
    OrderStatus.PENDING: "Order Placed",
    OrderStatus.CONFIRMED: "Confirmed",
    OrderStatus.PROCESSING: "Processing",
    OrderStatus.SHIPPED: "Shipped",
    OrderStatus.OUT_FOR_DELIVERY: "Out for Delivery",
    OrderStatus.DELIVERED: "Delivered",
    OrderStatus.CANCELLED: "Cancelled",
}

DEFAULT_DESCRIPTIONS = {
    OrderStatus.PENDING: "Your order has been placed.",
    OrderStatus.CONFIRMED: "Your order has been confirmed.",
    OrderStatus.PROCESSING: "Your order is being packed.",
    OrderStatus.SHIPPED: "Your order has been shipped.",
    OrderStatus.OUT_FOR_DELIVERY: "Your order is out for delivery.",
    OrderStatus.DELIVERED: "Your order has been delivered.",
    OrderStatus.CANCELLED: "Your order has been cancelled.",
}


def build_timeline(order: Order) -> list[TrackingStep]:
    entries = {entry.status: entry for entry in order.history}

    def step(status: OrderStatus, state: str) -> TrackingStep:
        entry = entries.get(status)
        return TrackingStep(
            status=status,
            label=LABELS[status],
            state=state,
            updated_at=entry.updated_at if entry else None,
            description=entry.description if entry else None,
        )

    if order.status == OrderStatus.CANCELLED:
        # Only the steps it really went through, then the cancellation.
        return [step(s, "done") for s in STEPS if s in entries] + [step(OrderStatus.CANCELLED, "cancelled")]

    current = STEPS.index(order.status)
    delivered = order.status == OrderStatus.DELIVERED
    return [
        step(s, "done" if i < current or delivered else "current" if i == current else "upcoming")
        for i, s in enumerate(STEPS)
    ]


def build_history(order: Order) -> list[StatusHistoryOut]:
    """Every recorded change, newest first."""
    return [
        StatusHistoryOut(
            id=entry.id,
            status=entry.status,
            label=LABELS[entry.status],
            updated_at=entry.updated_at,
            description=entry.description,
        )
        for entry in reversed(order.history)
    ]
