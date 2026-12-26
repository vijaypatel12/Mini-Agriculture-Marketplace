"""The only place cart and order totals are calculated."""

from collections.abc import Iterable
from dataclasses import dataclass
from decimal import ROUND_HALF_UP, Decimal

from app.config import GST_RATE
from app.schemas import LineOut, SellerGroup


@dataclass(frozen=True)
class Line:
    product_id: int | None
    product_name: str
    seller_id: int
    seller_name: str
    unit_price: Decimal  # what is charged, after any offer
    quantity: int
    available_stock: int | None = None
    original_unit_price: Decimal | None = None  # set only when an offer applied
    offer_title: str | None = None
    image_url: str | None = None

    @property
    def total(self) -> Decimal:
        return self.unit_price * self.quantity

    @property
    def discount(self) -> Decimal:
        if self.original_unit_price is None:
            return Decimal(0)
        return (self.original_unit_price - self.unit_price) * self.quantity


def calculate_totals(lines: Iterable[Line]) -> tuple[Decimal, Decimal, Decimal]:
    """Return (subtotal, GST, final total)."""
    subtotal = sum((line.total for line in lines), Decimal(0))
    gst = (subtotal * GST_RATE / 100).quantize(Decimal("0.01"), ROUND_HALF_UP)
    return subtotal, gst, subtotal + gst


def total_discount(lines: Iterable[Line]) -> Decimal:
    """Rupees saved through offers. Line prices already have this taken off."""
    return sum((line.discount for line in lines), Decimal(0))


def group_by_seller(lines: Iterable[Line]) -> list[SellerGroup]:
    groups: dict[int, SellerGroup] = {}
    for line in lines:
        group = groups.setdefault(
            line.seller_id,
            SellerGroup(seller_id=line.seller_id, seller_name=line.seller_name, items=[], subtotal=Decimal(0)),
        )
        group.items.append(
            LineOut(
                product_id=line.product_id,
                product_name=line.product_name,
                unit_price=line.unit_price,
                original_unit_price=line.original_unit_price or line.unit_price,
                offer_title=line.offer_title,
                quantity=line.quantity,
                line_total=line.total,
                available_stock=line.available_stock,
                image_url=line.image_url,
            )
        )
        group.subtotal += line.total
    return list(groups.values())
