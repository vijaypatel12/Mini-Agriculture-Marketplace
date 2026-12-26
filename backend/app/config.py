import logging
import secrets
from decimal import Decimal
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent

GST_RATE = Decimal("18")  # percent
DELIVERY_DAYS = 7  # first delivery estimate for a new order; admins can change it
LOW_STOCK_THRESHOLD = 5  # products with this much stock or less count as "low stock"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=BACKEND_DIR / ".env", extra="ignore")

    database_url: str = f"sqlite:///{(BACKEND_DIR / 'agrimarket.db').as_posix()}"
    secret_key: str = ""
    access_token_expire_minutes: int = 60
    admin_email: str = "admin@example.com"
    admin_password: str = ""
    upload_dir: Path = BACKEND_DIR / "uploads"  # product images uploaded by admins
    cors_origins: list[str] = ["http://localhost:5173", "http://127.0.0.1:5173"]
    # Extra allowed origins as a pattern, for hosts whose address is not known in advance.
    # The default covers this project's Render sites, whose address may carry a suffix
    # (bharat-agrolink-29lt.onrender.com), so the deployed frontend works without
    # any dashboard setting.
    cors_origin_regex: str = r"https://bharat-agrolink(-[a-z0-9]+)?\.onrender\.com"
    # A built copy of the frontend, committed so the API can serve the whole site.
    frontend_dist: Path = BACKEND_DIR / "site"


settings = Settings()

if not settings.secret_key:
    # Never fall back to a hard-coded key: anyone who read it could forge admin tokens.
    settings.secret_key = secrets.token_urlsafe(48)
    logging.getLogger("uvicorn.error").warning(
        "SECRET_KEY is not set; using a temporary one. Logins will reset on restart."
    )
elif len(settings.secret_key) < 32:
    raise RuntimeError("SECRET_KEY must be at least 32 characters long")
