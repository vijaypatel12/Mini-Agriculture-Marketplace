from datetime import date, datetime, timezone
from decimal import Decimal
from enum import StrEnum

from sqlalchemy import (
    JSON,
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    Enum,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.types import TypeDecorator

from app.database import Base


class Money(TypeDecorator):
    """Rupee amounts as Decimal in Python, stored as whole paise.

    SQLite has no decimal type and would otherwise store floats.
    """

    impl = Integer
    cache_ok = True

    def process_bind_param(self, value, dialect):
        return None if value is None else int(Decimal(value) * 100)

    def process_result_value(self, value, dialect):
        return None if value is None else Decimal(value) / 100


class UTCDateTime(TypeDecorator):
    """SQLite drops the timezone, so put UTC back when reading."""

    impl = DateTime
    cache_ok = True

    def process_bind_param(self, value, dialect):
        # Stored without a zone, so convert first: "18:00+05:30" must be saved as 12:30.
        if value is None or value.tzinfo is None:
            return value
        return value.astimezone(timezone.utc).replace(tzinfo=None)

    def process_result_value(self, value, dialect):
        return None if value is None else value.replace(tzinfo=timezone.utc)


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def enum_column(enum_class):
    return Enum(enum_class, native_enum=False, length=20, values_callable=lambda e: [m.value for m in e])


class Role(StrEnum):
    CUSTOMER = "customer"
    ADMIN = "admin"


class OrderStatus(StrEnum):
    PENDING = "pending"  # shown to people as "Order Placed"
    CONFIRMED = "confirmed"
    PROCESSING = "processing"
    SHIPPED = "shipped"
    OUT_FOR_DELIVERY = "out_for_delivery"
    DELIVERED = "delivered"
    CANCELLED = "cancelled"


class AddressType(StrEnum):
    HOME = "home"
    OFFICE = "office"
    OTHER = "other"


class DiscountType(StrEnum):
    PERCENTAGE = "percentage"  # discount_value is a percentage of the price
    FIXED = "fixed"  # discount_value is rupees off each unit


class User(Base):
    """Customers and admins; `role` tells them apart."""

    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100))
    email: Mapped[str] = mapped_column(String(254), unique=True)
    phone: Mapped[str | None] = mapped_column(String(20))  # optional; printed on invoices
    password_hash: Mapped[str] = mapped_column(String(60))
    role: Mapped[Role] = mapped_column(enum_column(Role), default=Role.CUSTOMER)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)


class Address(Base):
    """A delivery address saved by a customer. Orders copy the address they
    ship to, so editing or deleting one never changes a past order."""

    __tablename__ = "addresses"
    __table_args__ = (
        # At most one default per customer, enforced by the database itself.
        Index("ix_addresses_one_default", "user_id", unique=True, sqlite_where=text("is_default")),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    full_name: Mapped[str] = mapped_column(String(100))
    phone: Mapped[str] = mapped_column(String(10))
    house_number: Mapped[str] = mapped_column(String(50))
    street: Mapped[str] = mapped_column(String(100))
    landmark: Mapped[str | None] = mapped_column(String(80))
    city: Mapped[str] = mapped_column(String(60))
    state: Mapped[str] = mapped_column(String(60))
    pincode: Mapped[str] = mapped_column(String(6))
    address_type: Mapped[AddressType] = mapped_column(enum_column(AddressType), default=AddressType.HOME)
    is_default: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)


class Category(Base):
    __tablename__ = "categories"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100), unique=True)


class Seller(Base):
    __tablename__ = "sellers"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100), unique=True)
    email: Mapped[str | None] = mapped_column(String(254))
    phone: Mapped[str | None] = mapped_column(String(20))
    address: Mapped[str | None] = mapped_column(String(500))
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)


class Product(Base):
    __tablename__ = "products"
    __table_args__ = (CheckConstraint("price > 0"), CheckConstraint("stock >= 0"))

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(200))
    description: Mapped[str] = mapped_column(Text, default="")
    image_url: Mapped[str | None] = mapped_column(String(500))
    price: Mapped[Decimal] = mapped_column(Money)
    stock: Mapped[int] = mapped_column(default=0)
    # Inactive products stay in the admin panel but are hidden from customers.
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, server_default="1")
    category_id: Mapped[int] = mapped_column(ForeignKey("categories.id"), index=True)
    seller_id: Mapped[int] = mapped_column(ForeignKey("sellers.id"), index=True)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)

    category: Mapped[Category] = relationship(lazy="joined")
    seller: Mapped[Seller] = relationship(lazy="joined")

    # Not a column: the best current offer, filled in per request by services.offers.
    offer = None


class Offer(Base):
    """A discount on one product, on one category, or (neither set) on every product."""

    __tablename__ = "offers"
    __table_args__ = (
        CheckConstraint("discount_value > 0"),
        CheckConstraint("end_date > start_date"),
        CheckConstraint("product_id IS NULL OR category_id IS NULL"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    title: Mapped[str] = mapped_column(String(150))
    description: Mapped[str] = mapped_column(Text, default="")
    discount_type: Mapped[DiscountType] = mapped_column(enum_column(DiscountType))
    discount_value: Mapped[Decimal] = mapped_column(Money)  # percent, or rupees per unit
    product_id: Mapped[int | None] = mapped_column(ForeignKey("products.id", ondelete="CASCADE"), index=True)
    category_id: Mapped[int | None] = mapped_column(ForeignKey("categories.id", ondelete="CASCADE"), index=True)
    # The cart's value before discounts must reach this for the offer to apply.
    minimum_order_amount: Mapped[Decimal] = mapped_column(Money, default=Decimal(0))
    # Percentage offers only: the most rupees one unit can be reduced by.
    maximum_discount: Mapped[Decimal | None] = mapped_column(Money)
    start_date: Mapped[datetime] = mapped_column(UTCDateTime)
    end_date: Mapped[datetime] = mapped_column(UTCDateTime)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)

    product: Mapped[Product | None] = relationship(lazy="joined")
    category: Mapped[Category | None] = relationship(lazy="joined")

    @property
    def status(self) -> str:
        now = utcnow()
        if not self.is_active:
            return "inactive"
        if now < self.start_date:
            return "scheduled"
        if now >= self.end_date:
            return "expired"
        return "active"


class Cart(Base):
    __tablename__ = "carts"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), unique=True)
    updated_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)


class CartItem(Base):
    __tablename__ = "cart_items"
    __table_args__ = (UniqueConstraint("cart_id", "product_id"), CheckConstraint("quantity > 0"))

    id: Mapped[int] = mapped_column(primary_key=True)
    cart_id: Mapped[int] = mapped_column(ForeignKey("carts.id", ondelete="CASCADE"))
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id", ondelete="CASCADE"), index=True)
    quantity: Mapped[int]

    product: Mapped[Product] = relationship(lazy="joined")


class Order(Base):
    __tablename__ = "orders"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    status: Mapped[OrderStatus] = mapped_column(enum_column(OrderStatus), default=OrderStatus.PENDING)
    # Both are copies taken at checkout. `shipping_address` is the printable text;
    # `shipping_details` holds the same saved address field by field (null for
    # orders placed with a typed-in address).
    shipping_address: Mapped[str] = mapped_column(String(500))
    shipping_details: Mapped[dict | None] = mapped_column(JSON)
    subtotal: Mapped[Decimal] = mapped_column(Money)
    gst_amount: Mapped[Decimal] = mapped_column(Money)
    total: Mapped[Decimal] = mapped_column(Money)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)
    tracking_number: Mapped[str | None] = mapped_column(String(50))
    estimated_delivery: Mapped[date | None] = mapped_column(Date)
    shipped_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    delivered_at: Mapped[datetime | None] = mapped_column(UTCDateTime)

    items: Mapped[list["OrderItem"]] = relationship(lazy="selectin", order_by="OrderItem.id")
    history: Mapped[list["OrderStatusHistory"]] = relationship(order_by="OrderStatusHistory.id")
    user: Mapped[User] = relationship(lazy="joined")


class OrderItem(Base):
    """Copies names and price at purchase time, so later product edits or
    deletions never change past orders."""

    __tablename__ = "order_items"
    __table_args__ = (CheckConstraint("quantity > 0"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    order_id: Mapped[int] = mapped_column(ForeignKey("orders.id", ondelete="CASCADE"), index=True)
    product_id: Mapped[int | None] = mapped_column(ForeignKey("products.id", ondelete="SET NULL"), index=True)
    product_name: Mapped[str] = mapped_column(String(200))
    seller_id: Mapped[int] = mapped_column(ForeignKey("sellers.id"))
    seller_name: Mapped[str] = mapped_column(String(100))
    unit_price: Mapped[Decimal] = mapped_column(Money)  # the price paid, after any offer
    # Set only when an offer applied: the price before it, and the offer's title.
    original_price: Mapped[Decimal | None] = mapped_column(Money)
    offer_title: Mapped[str | None] = mapped_column(String(150))
    quantity: Mapped[int]

    # Only for showing the product's current photo; None once the product is deleted.
    product: Mapped[Product | None] = relationship(lazy="joined")


class OrderStatusHistory(Base):
    """One row per status an order has had, starting with "pending" when it is placed."""

    __tablename__ = "order_status_history"

    id: Mapped[int] = mapped_column(primary_key=True)
    order_id: Mapped[int] = mapped_column(ForeignKey("orders.id", ondelete="CASCADE"), index=True)
    status: Mapped[OrderStatus] = mapped_column(enum_column(OrderStatus))
    updated_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)
    description: Mapped[str] = mapped_column(String(300))
