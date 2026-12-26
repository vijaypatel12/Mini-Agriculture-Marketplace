from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select

from app.models import Category, Product, Seller
from app.schemas import Id, ProductCreate, ProductOut, ProductPage, ProductUpdate, StockUpdate
from app.security import DbSession, require_admin
from app.services.images import delete_if_unused
from app.services.offers import active_offers, attach_offers, covered_by

router = APIRouter(prefix="/api/products", tags=["Products"])
admin_only = [Depends(require_admin)]


def get_product_or_404(db: DbSession, product_id: int) -> Product:
    product = db.get(Product, product_id)
    if product is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Product not found")
    return product


def get_active_product_or_404(db: DbSession, product_id: int) -> Product:
    """For customers: a deactivated product looks the same as a missing one."""
    product = get_product_or_404(db, product_id)
    if not product.is_active:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Product not found")
    return product


def search_filter(term: str):
    return or_(Product.name.icontains(term, autoescape=True), Product.description.icontains(term, autoescape=True))


def _check_references(db: DbSession, values: dict) -> None:
    for field, model in (("category_id", Category), ("seller_id", Seller)):
        if field in values and db.get(model, values[field]) is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, f"{model.__name__} not found")


@router.get("", response_model=ProductPage)
def list_products(
    db: DbSession,
    search: Annotated[str | None, Query(max_length=100, description="Text in name or description")] = None,
    category_id: Annotated[Id | None, Query()] = None,
    on_offer: Annotated[bool, Query(description="Only products covered by an active offer")] = False,
    offer_id: Annotated[Id | None, Query(description="Only products covered by this active offer")] = None,
    skip: Annotated[int, Query(ge=0, le=1_000_000)] = 0,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
):
    """List, search and filter the active products. `total` counts every match, not just this page.

    Each product carries `offer`: its best current offer with the discounted price, or null."""
    offers = active_offers(db)
    query = select(Product).where(Product.is_active)
    if on_offer:
        query = query.where(covered_by(offers))
    if offer_id is not None:
        query = query.where(covered_by([offer for offer in offers if offer.id == offer_id]))
    if search and search.strip():
        query = query.where(search_filter(search.strip()))
    if category_id is not None:
        query = query.where(Product.category_id == category_id)
    total = db.scalar(select(func.count()).select_from(query.subquery()))
    items = db.scalars(query.order_by(Product.id).offset(skip).limit(limit)).all()
    return {"items": attach_offers(items, offers), "total": total}


@router.get("/{product_id}", response_model=ProductOut)
def get_product(product_id: Id, db: DbSession):
    product = get_active_product_or_404(db, product_id)
    attach_offers([product], active_offers(db))
    return product


@router.post("", response_model=ProductOut, status_code=status.HTTP_201_CREATED, dependencies=admin_only)
def create_product(data: ProductCreate, db: DbSession):
    values = data.model_dump()
    _check_references(db, values)
    product = Product(**values)
    db.add(product)
    db.commit()
    return product


@router.patch("/{product_id}", response_model=ProductOut, dependencies=admin_only)
def update_product(product_id: Id, data: ProductUpdate, db: DbSession):
    product = get_product_or_404(db, product_id)
    values = data.model_dump(exclude_unset=True)
    _check_references(db, values)
    old_image = product.image_url
    for field, value in values.items():
        setattr(product, field, value)
    db.commit()
    if product.image_url != old_image:
        delete_if_unused(db, old_image)
    return product


@router.patch("/{product_id}/stock", response_model=ProductOut, dependencies=admin_only)
def update_stock(product_id: Id, data: StockUpdate, db: DbSession):
    """Set the stock to an exact number."""
    product = get_product_or_404(db, product_id)
    product.stock = data.stock
    db.commit()
    return product


@router.delete("/{product_id}", status_code=status.HTTP_204_NO_CONTENT, dependencies=admin_only)
def delete_product(product_id: Id, db: DbSession):
    """Also removes the product from carts. Past orders keep their own copy."""
    product = get_product_or_404(db, product_id)
    image = product.image_url
    db.delete(product)
    db.commit()
    delete_if_unused(db, image)
