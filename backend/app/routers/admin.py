"""Admin panel API. Every route here requires an admin token."""

from collections import Counter
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, UploadFile, status
from sqlalchemy import func, or_, select

from app.config import LOW_STOCK_THRESHOLD
from app.models import Category, Order, OrderItem, OrderStatus, Product, Role, Seller, User
from app.routers.orders import order_response, tracking_response
from app.routers.products import search_filter
from app.schemas import (
    AddressOut,
    AdminOrderPage,
    CategoryAdminOut,
    CustomerDetail,
    CustomerOut,
    CustomerPage,
    DailySales,
    Dashboard,
    DashboardStats,
    Id,
    OrderTracking,
    OrderTrackingUpdate,
    ProductPage,
    SellerAdminOut,
    SellerSales,
    StatusCount,
    UploadOut,
)
from app.security import DbSession, require_admin
from app.services.addresses import list_addresses
from app.services.images import save_product_image
from app.services.orders import update_tracking

router = APIRouter(prefix="/api/admin", tags=["Admin"], dependencies=[Depends(require_admin)])

Search = Annotated[str | None, Query(max_length=100)]
Skip = Annotated[int, Query(ge=0, le=1_000_000)]
Limit = Annotated[int, Query(ge=1, le=100)]

NOT_CANCELLED = Order.status != OrderStatus.CANCELLED
LOW_STOCK = Product.is_active & (Product.stock <= LOW_STOCK_THRESHOLD)


def _count(db: DbSession, query) -> int:
    return db.scalar(select(func.count()).select_from(query.subquery()))


# --- Dashboard ---
@router.get("/dashboard", response_model=Dashboard)
def dashboard(
    db: DbSession,
    days: Annotated[int, Query(ge=7, le=90, description="Length of the sales overview")] = 14,
    tz_offset: Annotated[
        int, Query(ge=-720, le=840, description="Viewer's offset from UTC in minutes, for daily totals")
    ] = 330,
):
    stats = DashboardStats(
        total_products=db.scalar(select(func.count(Product.id))),
        active_products=db.scalar(select(func.count(Product.id)).where(Product.is_active)),
        total_orders=db.scalar(select(func.count(Order.id))),
        total_customers=db.scalar(select(func.count(User.id)).where(User.role == Role.CUSTOMER)),
        total_sellers=db.scalar(select(func.count(Seller.id))),
        total_revenue=db.scalar(select(func.sum(Order.total)).where(NOT_CANCELLED)) or Decimal(0),
        low_stock_products=db.scalar(select(func.count(Product.id)).where(LOW_STOCK)),
    )

    # Daily totals use the viewer's calendar days, not UTC days.
    viewer_tz = timezone(timedelta(minutes=tz_offset))
    today = datetime.now(viewer_tz).date()
    first_day = today - timedelta(days=days - 1)
    since = datetime.combine(first_day, datetime.min.time(), viewer_tz).astimezone(timezone.utc)
    sales = {first_day + timedelta(days=n): [0, Decimal(0)] for n in range(days)}
    rows = db.execute(select(Order.created_at, Order.total).where(NOT_CANCELLED, Order.created_at >= since))
    for created_at, total in rows:
        bucket = sales.get(created_at.astimezone(viewer_tz).date())
        if bucket:
            bucket[0] += 1
            bucket[1] += total

    counts = dict(db.execute(select(Order.status, func.count()).group_by(Order.status)).all())
    recent_orders = db.scalars(select(Order).order_by(Order.id.desc()).limit(5))

    return Dashboard(
        stats=stats,
        low_stock_threshold=LOW_STOCK_THRESHOLD,
        recent_orders=[order_response(order) for order in recent_orders],
        recent_products=db.scalars(select(Product).order_by(Product.id.desc()).limit(5)).all(),
        low_stock=db.scalars(select(Product).where(LOW_STOCK).order_by(Product.stock, Product.id).limit(5)).all(),
        sales=[DailySales(day=day, orders=count, revenue=revenue) for day, (count, revenue) in sales.items()],
        order_status=[StatusCount(status=s, count=counts.get(s, 0)) for s in OrderStatus],
    )


# --- Products ---
@router.get("/products", response_model=ProductPage)
def list_products(
    db: DbSession,
    search: Search = None,
    category_id: Annotated[Id | None, Query()] = None,
    seller_id: Annotated[Id | None, Query()] = None,
    active: Annotated[bool | None, Query(description="Omit to include both")] = None,
    low_stock: bool = False,
    skip: Skip = 0,
    limit: Limit = 50,
):
    """Like the public product list, but includes deactivated products."""
    query = select(Product)
    if search and search.strip():
        query = query.where(search_filter(search.strip()))
    if category_id is not None:
        query = query.where(Product.category_id == category_id)
    if seller_id is not None:
        query = query.where(Product.seller_id == seller_id)
    if active is not None:
        query = query.where(Product.is_active == active)
    if low_stock:
        query = query.where(LOW_STOCK)
    items = db.scalars(query.order_by(Product.id.desc()).offset(skip).limit(limit)).all()
    return {"items": items, "total": _count(db, query)}


@router.post("/uploads/product-image", response_model=UploadOut, status_code=status.HTTP_201_CREATED)
def upload_product_image(file: UploadFile):
    """Store an image and return its URL, to be saved as a product's `image_url`."""
    return {"url": save_product_image(file)}


# --- Categories and sellers ---
def _with_product_count(db: DbSession, model, column):
    count = func.count(Product.id)
    rows = db.execute(select(model, count).outerjoin(Product, column == model.id).group_by(model.id).order_by(model.name))
    return [{**{c.key: getattr(record, c.key) for c in model.__table__.columns}, "product_count": n} for record, n in rows]


@router.get("/categories", response_model=list[CategoryAdminOut])
def list_categories(db: DbSession):
    return _with_product_count(db, Category, Product.category_id)


@router.get("/sellers", response_model=list[SellerAdminOut])
def list_sellers(db: DbSession):
    return _with_product_count(db, Seller, Product.seller_id)


# --- Orders ---
@router.get("/orders", response_model=AdminOrderPage)
def list_orders(
    db: DbSession,
    search: Annotated[str | None, Query(max_length=100, description="Order number, customer name or email")] = None,
    order_status: Annotated[OrderStatus | None, Query(alias="status")] = None,
    seller_id: Annotated[Id | None, Query(description="Orders containing this seller's items")] = None,
    skip: Skip = 0,
    limit: Limit = 50,
):
    query = select(Order).join(User)
    if search and search.strip():
        term = search.strip()
        matches = [User.name.icontains(term, autoescape=True), User.email.icontains(term, autoescape=True)]
        number = term.removeprefix("#")
        if number.isascii() and number.isdigit() and len(number) <= 18:
            matches.append(Order.id == int(number))
        query = query.where(or_(*matches))
    if order_status:
        query = query.where(Order.status == order_status)
    if seller_id is not None:
        query = query.where(Order.id.in_(select(OrderItem.order_id).where(OrderItem.seller_id == seller_id)))
    orders = db.scalars(query.order_by(Order.id.desc()).offset(skip).limit(limit))
    return AdminOrderPage(
        items=[order_response(order) for order in orders],
        total=_count(db, query.with_only_columns(Order.id)),
    )


@router.put("/orders/{order_id}/status", response_model=OrderTracking)
def update_order(order_id: Id, data: OrderTrackingUpdate, db: DbSession):
    """Change the status, tracking number and/or estimated delivery date.
    Every status change is added to the order's history."""
    order = db.get(Order, order_id)
    if order is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Order not found")
    return tracking_response(update_tracking(db, order, data.model_dump(exclude_unset=True)))


@router.get("/orders/by-seller", response_model=list[SellerSales])
def orders_by_seller(db: DbSession):
    """Each seller's share of the orders that were not cancelled, biggest first."""
    revenue = func.sum(OrderItem.unit_price * OrderItem.quantity)
    rows = db.execute(
        select(
            OrderItem.seller_id,
            func.max(OrderItem.seller_name),
            func.count(OrderItem.order_id.distinct()),
            func.sum(OrderItem.quantity),
            revenue,
        )
        .join(Order)
        .where(NOT_CANCELLED)
        .group_by(OrderItem.seller_id)
        .order_by(revenue.desc())
    )
    # The sum comes back in paise, the unit the Money column stores.
    return [
        SellerSales(seller_id=i, seller_name=name, order_count=orders, units_sold=units, revenue=Decimal(paise) / 100)
        for i, name, orders, units, paise in rows
    ]


# --- Customers ---
def _customers_query():
    """Customers with their order count and spend; cancelled orders don't count as spend."""
    spent = func.coalesce(func.sum(Order.total).filter(NOT_CANCELLED), 0)
    return (
        select(User, func.count(Order.id), spent)
        .outerjoin(Order, Order.user_id == User.id)
        .where(User.role == Role.CUSTOMER)
        .group_by(User.id)
    )


def _customer(user: User, order_count: int, spent) -> dict:
    return {
        "id": user.id,
        "name": user.name,
        "email": user.email,
        "role": user.role,
        "created_at": user.created_at,
        "order_count": order_count,
        "total_spent": Decimal(spent),
    }


@router.get("/customers", response_model=CustomerPage)
def list_customers(db: DbSession, search: Search = None, skip: Skip = 0, limit: Limit = 50):
    query = _customers_query()
    if search and search.strip():
        term = search.strip()
        query = query.where(or_(User.name.icontains(term, autoescape=True), User.email.icontains(term, autoescape=True)))
    rows = db.execute(query.order_by(User.id.desc()).offset(skip).limit(limit))
    return {"items": [_customer(*row) for row in rows], "total": _count(db, query.with_only_columns(User.id))}


@router.get("/customers/{customer_id}", response_model=CustomerDetail)
def get_customer(customer_id: Id, db: DbSession):
    """A customer with their full order history, newest first."""
    row = db.execute(_customers_query().where(User.id == customer_id)).first()
    if row is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Customer not found")
    orders = db.scalars(select(Order).where(Order.user_id == customer_id).order_by(Order.id.desc()))
    return {**_customer(*row), "orders": [order_response(order) for order in orders]}


@router.get("/customers/{customer_id}/addresses", response_model=list[AddressOut])
def customer_addresses(customer_id: Id, db: DbSession):
    """The delivery addresses a customer has saved, default first."""
    customer = db.get(User, customer_id)
    if customer is None or customer.role != Role.CUSTOMER:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Customer not found")
    return list_addresses(db, customer_id)
