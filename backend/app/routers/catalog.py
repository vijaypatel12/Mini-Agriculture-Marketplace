"""Categories and sellers: the lookup lists that products refer to."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select

from app.models import Category, OrderItem, Product, Seller
from app.schemas import Id, NameCreate, NamedOut, SellerOut, SellerSave, SellerUpdate
from app.security import DbSession, require_admin

router = APIRouter(prefix="/api", tags=["Categories and sellers"])
admin_only = [Depends(require_admin)]


def _check_name_free(db: DbSession, model: type[Category] | type[Seller], name: str, own_id: int | None = None):
    if db.scalar(select(model.id).where(model.name == name, model.id != own_id)):
        raise HTTPException(status.HTTP_409_CONFLICT, f"{model.__name__} already exists")


def _get_or_404(db: DbSession, model: type[Category] | type[Seller], record_id: int):
    record = db.get(model, record_id)
    if record is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"{model.__name__} not found")
    return record


def _has_products(db: DbSession, column, record_id: int) -> bool:
    return db.scalar(select(Product.id).where(column == record_id).limit(1)) is not None


# --- Categories ---
@router.get("/categories", response_model=list[NamedOut])
def list_categories(db: DbSession):
    return db.scalars(select(Category).order_by(Category.name)).all()


@router.post("/categories", response_model=NamedOut, status_code=201, dependencies=admin_only)
def create_category(data: NameCreate, db: DbSession):
    _check_name_free(db, Category, data.name)
    category = Category(name=data.name)
    db.add(category)
    db.commit()
    return category


@router.patch("/categories/{category_id}", response_model=NamedOut, dependencies=admin_only)
def update_category(category_id: Id, data: NameCreate, db: DbSession):
    category = _get_or_404(db, Category, category_id)
    _check_name_free(db, Category, data.name, category.id)
    category.name = data.name
    db.commit()
    return category


@router.delete("/categories/{category_id}", status_code=status.HTTP_204_NO_CONTENT, dependencies=admin_only)
def delete_category(category_id: Id, db: DbSession):
    category = _get_or_404(db, Category, category_id)
    if _has_products(db, Product.category_id, category.id):
        raise HTTPException(
            status.HTTP_409_CONFLICT, "Category still has products; move or delete them first"
        )
    db.delete(category)
    db.commit()


# --- Sellers ---
@router.get("/sellers", response_model=list[NamedOut])
def list_sellers(db: DbSession):
    """Public list: names only. Contact details are in the admin API."""
    return db.scalars(select(Seller).order_by(Seller.name)).all()


@router.post("/sellers", response_model=NamedOut, status_code=201, dependencies=admin_only)
def create_seller(data: SellerSave, db: DbSession):
    _check_name_free(db, Seller, data.name)
    seller = Seller(**data.model_dump())
    db.add(seller)
    db.commit()
    return seller


@router.patch("/sellers/{seller_id}", response_model=SellerOut, dependencies=admin_only)
def update_seller(seller_id: Id, data: SellerUpdate, db: DbSession):
    """Past orders keep the name the seller had at the time."""
    seller = _get_or_404(db, Seller, seller_id)
    values = data.model_dump(exclude_unset=True)
    if "name" in values:
        _check_name_free(db, Seller, values["name"], seller.id)
    for field, value in values.items():
        setattr(seller, field, value)
    db.commit()
    return seller


@router.delete("/sellers/{seller_id}", status_code=status.HTTP_204_NO_CONTENT, dependencies=admin_only)
def delete_seller(seller_id: Id, db: DbSession):
    seller = _get_or_404(db, Seller, seller_id)
    if _has_products(db, Product.seller_id, seller.id):
        raise HTTPException(status.HTTP_409_CONFLICT, "Seller still has products; move or delete them first")
    if db.scalar(select(OrderItem.id).where(OrderItem.seller_id == seller.id).limit(1)):
        raise HTTPException(status.HTTP_409_CONFLICT, "Seller appears in past orders and cannot be deleted")
    db.delete(seller)
    db.commit()
