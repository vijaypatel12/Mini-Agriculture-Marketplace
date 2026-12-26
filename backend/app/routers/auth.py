import time
from collections import defaultdict
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import select

from app.models import Role, User
from app.schemas import Token, UserCreate, UserOut
from app.security import CurrentUser, DbSession, create_access_token, hash_password, verify_password

router = APIRouter(prefix="/api/auth", tags=["Authentication"])

LoginForm = Annotated[OAuth2PasswordRequestForm, Depends()]

# Checked when the email is unknown, so response time doesn't reveal which emails exist.
_DUMMY_HASH = hash_password("no-such-user")


# Slows password guessing: after MAX_FAILURES failed logins from one address,
# further attempts are refused until the oldest failure is FAILURE_WINDOW old.
# Kept in memory, so it is per server process and resets on restart.
MAX_FAILURES = 10
FAILURE_WINDOW = 15 * 60  # seconds
failed_logins: dict[str, list[float]] = defaultdict(list)


def _recent_failures(address: str) -> list[float]:
    cutoff = time.monotonic() - FAILURE_WINDOW
    recent = [t for t in failed_logins[address] if t > cutoff]
    if recent:
        failed_logins[address] = recent
    else:
        failed_logins.pop(address, None)
    return recent


def _record_failure(address: str) -> None:
    if len(failed_logins) > 10_000:  # keep memory bounded under a flood of addresses
        for other in list(failed_logins):
            _recent_failures(other)
    failed_logins[address].append(time.monotonic())


def _authenticate(db: DbSession, form: OAuth2PasswordRequestForm, request: Request, admin_only=False) -> User:
    address = request.client.host if request.client else "unknown"
    failures = _recent_failures(address)
    if len(failures) >= MAX_FAILURES:
        wait = int(failures[0] + FAILURE_WINDOW - time.monotonic()) + 1
        raise HTTPException(
            status.HTTP_429_TOO_MANY_REQUESTS,
            "Too many failed login attempts; try again later",
            {"Retry-After": str(wait)},
        )

    user = db.scalar(select(User).where(User.email == form.username.strip().lower()))
    password_ok = verify_password(form.password, user.password_hash if user else _DUMMY_HASH)
    if user is None or not password_ok:
        _record_failure(address)
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED, "Incorrect email or password", {"WWW-Authenticate": "Bearer"}
        )
    if admin_only and user.role != Role.ADMIN:
        _record_failure(address)
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Admin access required")
    return user


@router.post("/register", response_model=UserOut, status_code=status.HTTP_201_CREATED)
def register(data: UserCreate, db: DbSession):
    """Create a customer account. Admins cannot be created here."""
    if db.scalar(select(User.id).where(User.email == data.email)):
        raise HTTPException(status.HTTP_409_CONFLICT, "Email is already registered")
    user = User(
        name=data.name, email=data.email, phone=data.phone, password_hash=hash_password(data.password)
    )
    db.add(user)
    db.commit()
    return user


@router.post("/login", response_model=Token)
def login(form: LoginForm, db: DbSession, request: Request):
    """Form fields: `username` (the email address) and `password`."""
    return Token(access_token=create_access_token(_authenticate(db, form, request)))


@router.post("/admin/login", response_model=Token)
def admin_login(form: LoginForm, db: DbSession, request: Request):
    """Same as login, but refuses accounts that are not admins."""
    return Token(access_token=create_access_token(_authenticate(db, form, request, admin_only=True)))


@router.get("/me", response_model=UserOut)
def me(user: CurrentUser):
    return user
