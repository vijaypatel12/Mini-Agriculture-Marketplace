from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select

from app.models import Category, DiscountType, Offer, Product, utcnow
from app.schemas import Id, OfferOut, OfferSave
from app.security import DbSession, require_admin
from app.services.offers import active_offers

router = APIRouter(prefix="/api", tags=["Offers"])
admin_only = [Depends(require_admin)]


def _get_or_404(db: DbSession, offer_id: int) -> Offer:
    offer = db.get(Offer, offer_id)
    if offer is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Offer not found")
    return offer


def _check(db: DbSession, data: OfferSave, existing: Offer | None = None) -> None:
    """The checks that need the database or the clock; OfferSave does the rest."""
    product = None
    if data.product_id is not None:
        product = db.get(Product, data.product_id)
        if product is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Product not found")
    if data.category_id is not None and db.get(Category, data.category_id) is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Category not found")
    if product and data.discount_type == DiscountType.FIXED and data.discount_value >= product.price:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            f"The discount must be less than the product's price (₹{product.price:.2f})",
        )
    # An offer that has already ended can still be edited or switched off,
    # but a new end date has to be in the future.
    end_date_is_new = existing is None or existing.end_date != data.end_date
    if end_date_is_new and data.end_date <= utcnow():
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "The end date must be in the future")


@router.get("/offers", response_model=list[OfferOut], dependencies=admin_only)
def list_offers(db: DbSession):
    """Admin: every offer, newest first, including scheduled, expired and switched-off ones."""
    return db.scalars(select(Offer).order_by(Offer.id.desc())).all()


@router.get("/offers/active", response_model=list[OfferOut])
def list_active_offers(db: DbSession):
    """Public: offers running right now, soonest to end first. Expired, scheduled
    and switched-off offers are never included."""
    return active_offers(db)


@router.post("/admin/offers", response_model=OfferOut, status_code=status.HTTP_201_CREATED, dependencies=admin_only)
def create_offer(data: OfferSave, db: DbSession):
    _check(db, data)
    offer = Offer(**data.model_dump())
    db.add(offer)
    db.commit()
    return offer


@router.put("/admin/offers/{offer_id}", response_model=OfferOut, dependencies=admin_only)
def update_offer(offer_id: Id, data: OfferSave, db: DbSession):
    """Replace the offer. Send `is_active` false to switch it off without deleting it."""
    offer = _get_or_404(db, offer_id)
    _check(db, data, offer)
    for field, value in data.model_dump().items():
        setattr(offer, field, value)
    db.commit()
    return offer


@router.delete("/admin/offers/{offer_id}", status_code=status.HTTP_204_NO_CONTENT, dependencies=admin_only)
def delete_offer(offer_id: Id, db: DbSession):
    """Past orders keep the prices they were placed at."""
    db.delete(_get_or_404(db, offer_id))
    db.commit()
