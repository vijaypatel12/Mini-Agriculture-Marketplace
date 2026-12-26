from fastapi import HTTPException, status
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.models import Address, User
from app.schemas import AddressFields, AddressSave

MAX_ADDRESSES = 20  # per customer


def list_addresses(db: Session, user_id: int) -> list[Address]:
    """Default first, then newest first."""
    query = select(Address).where(Address.user_id == user_id).order_by(Address.is_default.desc(), Address.id.desc())
    return list(db.scalars(query))


def get_address_or_404(db: Session, user: User, address_id: int) -> Address:
    address = db.get(Address, address_id)
    # Someone else's address looks the same as a missing one.
    if address is None or address.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Address not found")
    return address


def _clear_default(db: Session, user_id: int) -> None:
    db.execute(update(Address).where(Address.user_id == user_id, Address.is_default).values(is_default=False))


def create_address(db: Session, user: User, data: AddressSave) -> Address:
    count = db.scalar(select(func.count(Address.id)).where(Address.user_id == user.id))
    if count >= MAX_ADDRESSES:
        raise HTTPException(
            status.HTTP_409_CONFLICT, f"You can save up to {MAX_ADDRESSES} addresses. Delete one to add another."
        )
    is_default = data.is_default or count == 0
    if is_default:
        _clear_default(db, user.id)
    address = Address(user_id=user.id, **data.model_dump(exclude={"is_default"}), is_default=is_default)
    db.add(address)
    db.commit()
    return address


def update_address(db: Session, address: Address, data: AddressSave) -> Address:
    for field, value in data.model_dump(exclude={"is_default"}).items():
        setattr(address, field, value)
    if data.is_default and not address.is_default:
        _clear_default(db, address.user_id)
        address.is_default = True
    db.commit()
    return address


def set_default(db: Session, address: Address) -> Address:
    if not address.is_default:
        _clear_default(db, address.user_id)
        address.is_default = True
        db.commit()
    return address


def delete_address(db: Session, address: Address) -> None:
    """Deleting the default hands the role to the newest address that is left."""
    db.delete(address)
    db.flush()
    if address.is_default:
        newest = db.scalar(select(Address).where(Address.user_id == address.user_id).order_by(Address.id.desc()).limit(1))
        if newest:
            newest.is_default = True
    db.commit()


def address_snapshot(address: Address) -> dict:
    """The copy of a saved address that an order keeps."""
    return AddressFields.model_validate(address, from_attributes=True).model_dump(mode="json")


def format_address(details: dict) -> str:
    """A snapshot as the lines printed on an order."""
    lines = [
        f"{details['full_name']}, +91 {details['phone']}",
        f"{details['house_number']}, {details['street']}",
        f"Landmark: {details['landmark']}" if details.get("landmark") else None,
        f"{details['city']}, {details['state']} - {details['pincode']}",
    ]
    return "\n".join(line for line in lines if line)
