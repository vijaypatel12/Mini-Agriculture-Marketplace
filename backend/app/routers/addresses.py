from fastapi import APIRouter, status

from app.schemas import AddressOut, AddressSave, Id
from app.security import CurrentUser, DbSession
from app.services import addresses as service

# Every route works on the signed-in user's own addresses only.
router = APIRouter(prefix="/api/addresses", tags=["Addresses"])


@router.get("", response_model=list[AddressOut])
def my_addresses(user: CurrentUser, db: DbSession):
    """The default address first, then the newest."""
    return service.list_addresses(db, user.id)


@router.post("", response_model=AddressOut, status_code=status.HTTP_201_CREATED)
def add_address(data: AddressSave, user: CurrentUser, db: DbSession):
    return service.create_address(db, user, data)


@router.put("/{address_id}", response_model=AddressOut)
def edit_address(address_id: Id, data: AddressSave, user: CurrentUser, db: DbSession):
    return service.update_address(db, service.get_address_or_404(db, user, address_id), data)


@router.delete("/{address_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_address(address_id: Id, user: CurrentUser, db: DbSession):
    service.delete_address(db, service.get_address_or_404(db, user, address_id))


@router.put("/{address_id}/default", response_model=AddressOut)
def make_default(address_id: Id, user: CurrentUser, db: DbSession):
    return service.set_default(db, service.get_address_or_404(db, user, address_id))
