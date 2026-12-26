from datetime import date, datetime
from decimal import Decimal
from typing import Annotated, Literal

from pydantic import (
    AfterValidator,
    AwareDatetime,
    BaseModel,
    ConfigDict,
    EmailStr,
    Field,
    PlainSerializer,
    StringConstraints,
    model_validator,
)

from app.models import AddressType, DiscountType, OrderStatus, Role

MAX_ID = 2**63 - 1  # largest integer SQLite can store


def _check_password_bytes(value: str) -> str:
    if len(value.encode()) > 72:
        raise ValueError("Password must be at most 72 bytes")  # bcrypt's limit
    return value


Id = Annotated[int, Field(ge=1, le=MAX_ID)]
Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
ProductName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
Email = Annotated[EmailStr, AfterValidator(str.lower)]
Password = Annotated[str, Field(min_length=8), AfterValidator(_check_password_bytes)]
Phone = Annotated[str, StringConstraints(strip_whitespace=True, pattern=r"^\+?[0-9][0-9 ()-]{5,18}$")]
Description = Annotated[str, Field(max_length=5000)]
ImageUrl = Annotated[str, Field(max_length=500, pattern=r"^(https?://|/)")]
Price = Annotated[Decimal, Field(gt=0, le=10_000_000, decimal_places=2)]
Stock = Annotated[int, Field(ge=0, le=1_000_000)]
Quantity = Annotated[int, Field(ge=1, le=1_000_000)]
Amount = Annotated[Decimal, PlainSerializer(float, return_type=float, when_used="json")]


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# --- Auth ---
class UserCreate(BaseModel):
    name: Name
    email: Email
    password: Password
    phone: Phone | None = None


class UserOut(ORMModel):
    id: int
    name: str
    email: str
    phone: str | None = None
    role: Role
    created_at: datetime


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"


# --- Catalogue ---
class NameCreate(BaseModel):
    name: Name


class NamedOut(ORMModel):
    id: int
    name: str


class CategoryAdminOut(NamedOut):
    product_count: int


class SellerSave(BaseModel):
    name: Name
    email: Email | None = None
    phone: Phone | None = None
    address: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)] | None = None


class SellerUpdate(BaseModel):
    """Send only the fields to change. The contact fields accept null to clear them."""

    name: Name = None
    email: Email | None = None
    phone: Phone | None = None
    address: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)] | None = None


class SellerOut(NamedOut):
    email: str | None
    phone: str | None
    address: str | None
    created_at: datetime


class SellerAdminOut(SellerOut):
    product_count: int


class ProductCreate(BaseModel):
    name: ProductName
    description: Description = ""
    image_url: ImageUrl | None = None
    price: Price
    stock: Stock = 0
    is_active: bool = True
    category_id: Id
    seller_id: Id


class ProductUpdate(BaseModel):
    """Send only the fields to change. The None defaults mean "not sent";
    an explicit null is rejected except for image_url."""

    name: ProductName = None
    description: Description = None
    image_url: ImageUrl | None = None
    price: Price = None
    stock: Stock = None
    is_active: bool = None
    category_id: Id = None
    seller_id: Id = None


class StockUpdate(BaseModel):
    stock: Stock


class ProductOffer(BaseModel):
    """The best offer running on a product right now, worked out by the backend."""

    id: int
    title: str
    discount_type: DiscountType
    discount_value: Amount
    discounted_price: Amount  # price of one unit with the offer
    discount_amount: Amount  # rupees off one unit
    discount_percent: int  # discount_amount as a share of the price, rounded
    minimum_order_amount: Amount  # 0 when the offer has no minimum
    end_date: datetime


class ProductOut(ORMModel):
    id: int
    name: str
    description: str
    image_url: str | None
    price: Amount
    stock: int
    is_active: bool
    category: NamedOut
    seller: NamedOut
    created_at: datetime
    offer: ProductOffer | None = None  # storefront responses only


class ProductPage(BaseModel):
    items: list[ProductOut]
    total: int


# --- Cart and order totals ---
class CartItemAdd(BaseModel):
    product_id: Id
    quantity: Quantity = 1


class CartItemUpdate(BaseModel):
    quantity: Quantity


class LineOut(BaseModel):
    product_id: int | None  # null once the product has been deleted
    product_name: str
    unit_price: Amount  # what is charged, after any offer
    original_unit_price: Amount  # same as unit_price when no offer applied
    offer_title: str | None = None
    quantity: int
    line_total: Amount
    available_stock: int | None = None  # cart lines only: units in stock right now
    image_url: str | None = None  # the product's current photo; null if it has none or was deleted


class SellerGroup(BaseModel):
    seller_id: int
    seller_name: str
    items: list[LineOut]
    subtotal: Amount


class Totals(BaseModel):
    sellers: list[SellerGroup]
    discount: Amount  # saved through offers; already taken off the subtotal
    subtotal: Amount
    gst_amount: Amount
    total: Amount


# --- Saved addresses ---
def _text(max_length: int):
    return Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=max_length)]


def _blank_to_none(value: str | None) -> str | None:
    return value or None


Mobile = Annotated[
    str,
    StringConstraints(strip_whitespace=True, pattern=r"^[6-9][0-9]{9}$"),
    Field(description="10-digit Indian mobile number, without +91"),
]
Pincode = Annotated[
    str, StringConstraints(strip_whitespace=True, pattern=r"^[1-9][0-9]{5}$"), Field(description="6-digit PIN code")
]


class AddressFields(BaseModel):
    """The address itself. An order keeps a copy of exactly these fields."""

    full_name: _text(100)
    phone: Mobile
    house_number: _text(50)
    street: _text(100)
    landmark: Annotated[
        str | None, StringConstraints(strip_whitespace=True, max_length=80), AfterValidator(_blank_to_none)
    ] = None
    city: _text(60)
    state: _text(60)
    pincode: Pincode
    address_type: AddressType = AddressType.HOME


class AddressSave(AddressFields):
    """A customer's first address is always the default. Sending false never
    clears the default; make another address the default instead."""

    is_default: bool = False


class AddressOut(AddressFields, ORMModel):
    id: int
    user_id: int
    is_default: bool
    created_at: datetime


# --- Orders ---
class OrderCreate(BaseModel):
    """Send `address_id` (one of the customer's saved addresses) or, for
    clients without an address book, the address as plain text."""

    address_id: Id | None = None
    shipping_address: (
        Annotated[str, StringConstraints(strip_whitespace=True, min_length=5, max_length=500)] | None
    ) = None

    @model_validator(mode="after")
    def _exactly_one_address(self):
        if (self.address_id is None) == (self.shipping_address is None):
            raise ValueError("Send either address_id or shipping_address")
        return self


class OrderStatusUpdate(BaseModel):
    status: OrderStatus


class OrderTrackingUpdate(BaseModel):
    """Send only what should change. null clears the tracking number or the date."""

    status: OrderStatus = None
    tracking_number: (
        Annotated[str, StringConstraints(strip_whitespace=True, pattern=r"^[A-Za-z0-9][A-Za-z0-9 /_-]{2,49}$")] | None
    ) = None
    estimated_delivery: date | None = None
    # Shown to the customer with the status change; a standard sentence is used if empty.
    description: Annotated[str, StringConstraints(strip_whitespace=True, max_length=300)] | None = None


class OrderOut(Totals):
    id: int
    user_id: int
    customer_name: str
    customer_email: str
    status: OrderStatus
    shipping_address: str
    shipping_details: AddressFields | None  # null when the address was typed in as text
    created_at: datetime
    next_statuses: list[OrderStatus]  # what an admin may change the status to
    tracking_number: str | None
    estimated_delivery: date | None
    shipped_at: datetime | None
    delivered_at: datetime | None


class StatusHistoryOut(ORMModel):
    id: int
    status: OrderStatus
    label: str
    updated_at: datetime
    description: str


class TrackingStep(BaseModel):
    status: OrderStatus
    label: str
    state: Literal["done", "current", "upcoming", "cancelled"]
    updated_at: datetime | None  # null if not reached, or reached before tracking existed
    description: str | None


class OrderTracking(OrderOut):
    order_status: OrderStatus  # same value as `status`
    status_label: str
    timeline: list[TrackingStep]
    history: list[StatusHistoryOut]


# --- Offers ---
class OfferSave(BaseModel):
    """Create or replace an offer. Leave product_id and category_id empty for a store-wide offer."""

    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=150)]
    description: Annotated[str, StringConstraints(strip_whitespace=True, max_length=1000)] = ""
    discount_type: DiscountType
    discount_value: Price
    product_id: Id | None = None
    category_id: Id | None = None
    minimum_order_amount: Annotated[Decimal, Field(ge=0, le=10_000_000, decimal_places=2)] = Decimal(0)
    maximum_discount: Price | None = None
    start_date: AwareDatetime
    end_date: AwareDatetime
    is_active: bool = True

    @model_validator(mode="after")
    def _check(self):
        if self.discount_type == DiscountType.PERCENTAGE and self.discount_value >= 100:
            raise ValueError("A percentage discount must be below 100")
        if self.discount_type == DiscountType.FIXED and self.maximum_discount is not None:
            raise ValueError("A maximum discount can only be set on a percentage offer")
        if self.product_id is not None and self.category_id is not None:
            raise ValueError("Apply the offer to a product or to a category, not both")
        if not all(2000 <= moment.year <= 2100 for moment in (self.start_date, self.end_date)):
            raise ValueError("Offer dates must be between the years 2000 and 2100")
        if self.end_date <= self.start_date:
            raise ValueError("The end date must be after the start date")
        return self


class OfferOut(ORMModel):
    id: int
    title: str
    description: str
    discount_type: DiscountType
    discount_value: Amount
    product_id: int | None
    category_id: int | None
    product: NamedOut | None
    category: NamedOut | None
    minimum_order_amount: Amount
    maximum_discount: Amount | None
    start_date: datetime
    end_date: datetime
    is_active: bool
    status: Literal["active", "scheduled", "expired", "inactive"]


# --- Admin panel ---
class UploadOut(BaseModel):
    url: str


class AdminOrderPage(BaseModel):
    items: list[OrderOut]
    total: int


class SellerSales(BaseModel):
    """One seller's share of the orders that were not cancelled."""

    seller_id: int
    seller_name: str
    order_count: int
    units_sold: int
    revenue: Amount  # before GST


class CustomerOut(UserOut):
    order_count: int
    total_spent: Amount  # cancelled orders excluded


class CustomerPage(BaseModel):
    items: list[CustomerOut]
    total: int


class CustomerDetail(CustomerOut):
    orders: list[OrderOut]


class DashboardStats(BaseModel):
    total_products: int
    active_products: int
    total_orders: int
    total_customers: int
    total_sellers: int
    total_revenue: Amount  # cancelled orders excluded
    low_stock_products: int


class DailySales(BaseModel):
    day: date
    orders: int
    revenue: Amount


class StatusCount(BaseModel):
    status: OrderStatus
    count: int


class Dashboard(BaseModel):
    stats: DashboardStats
    low_stock_threshold: int
    recent_orders: list[OrderOut]
    recent_products: list[ProductOut]
    low_stock: list[ProductOut]
    sales: list[DailySales]
    order_status: list[StatusCount]
