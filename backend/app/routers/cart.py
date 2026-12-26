from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select

from app.models import Cart, CartItem, Product, User
from app.routers.products import get_active_product_or_404
from app.schemas import CartItemAdd, CartItemUpdate, Id, Totals
from app.security import CurrentUser, DbSession
from app.services.cart import cart_lines, get_cart_items
from app.services.pricing import calculate_totals, group_by_seller, total_discount

router = APIRouter(prefix="/api/cart", tags=["Cart"])


def _cart_response(db: DbSession, user: User) -> Totals:
    lines = cart_lines(db, get_cart_items(db, user))
    subtotal, gst, total = calculate_totals(lines)
    return Totals(
        sellers=group_by_seller(lines),
        discount=total_discount(lines),
        subtotal=subtotal,
        gst_amount=gst,
        total=total,
    )


def _find_item(db: DbSession, user: User, product_id: int) -> CartItem | None:
    return db.scalar(
        select(CartItem).join(Cart).where(Cart.user_id == user.id, CartItem.product_id == product_id)
    )


def _find_item_or_404(db: DbSession, user: User, product_id: int) -> CartItem:
    item = _find_item(db, user, product_id)
    if item is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Product is not in the cart")
    return item


def _check_stock(product: Product, quantity: int) -> None:
    if not product.is_active:
        raise HTTPException(status.HTTP_409_CONFLICT, f"{product.name} is no longer available")
    if product.stock == 0:
        raise HTTPException(status.HTTP_409_CONFLICT, f"{product.name} is out of stock")
    if quantity > product.stock:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            f"Not enough stock for {product.name}: {product.stock} available, {quantity} requested",
        )


@router.get("", response_model=Totals)
def get_cart(user: CurrentUser, db: DbSession):
    return _cart_response(db, user)


@router.post("/items", response_model=Totals, status_code=status.HTTP_201_CREATED)
def add_to_cart(data: CartItemAdd, user: CurrentUser, db: DbSession):
    """Add a product; if it is already in the cart, the quantities are summed."""
    product = get_active_product_or_404(db, data.product_id)
    item = _find_item(db, user, product.id)
    quantity = data.quantity + (item.quantity if item else 0)
    _check_stock(product, quantity)

    if item:
        item.quantity = quantity
    else:
        cart = db.scalar(select(Cart).where(Cart.user_id == user.id))
        if cart is None:
            cart = Cart(user_id=user.id)
            db.add(cart)
            db.flush()
        db.add(CartItem(cart_id=cart.id, product_id=product.id, quantity=quantity))
    db.commit()
    return _cart_response(db, user)


@router.put("/items/{product_id}", response_model=Totals)
def update_quantity(product_id: Id, data: CartItemUpdate, user: CurrentUser, db: DbSession):
    """Set the exact quantity. To remove a product, use DELETE."""
    item = _find_item_or_404(db, user, product_id)
    _check_stock(item.product, data.quantity)
    item.quantity = data.quantity
    db.commit()
    return _cart_response(db, user)


@router.delete("/items/{product_id}", response_model=Totals)
def remove_from_cart(product_id: Id, user: CurrentUser, db: DbSession):
    db.delete(_find_item_or_404(db, user, product_id))
    db.commit()
    return _cart_response(db, user)


@router.delete("", response_model=Totals)
def clear_cart(user: CurrentUser, db: DbSession):
    for item in get_cart_items(db, user):
        db.delete(item)
    db.commit()
    return _cart_response(db, user)
