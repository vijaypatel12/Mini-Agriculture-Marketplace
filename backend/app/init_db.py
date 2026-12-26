"""Create the database tables: python -m app.init_db"""

from sqlalchemy import inspect

from app import models  # noqa: F401  (registers the tables on Base)
from app.database import Base, engine

# Columns added after the first release. create_all() never alters an existing
# table, so databases created before then get these added in place.
ADDED_COLUMNS = {
    "orders": {
        "shipping_details": "JSON",
        "tracking_number": "VARCHAR(50)",
        "estimated_delivery": "DATE",
        "shipped_at": "DATETIME",
        "delivered_at": "DATETIME",
    },
    "users": {"phone": "VARCHAR(20)"},
    "products": {"is_active": "BOOLEAN NOT NULL DEFAULT 1"},
    "sellers": {"email": "VARCHAR(254)", "phone": "VARCHAR(20)", "address": "VARCHAR(500)"},
    "order_items": {"original_price": "INTEGER", "offer_title": "VARCHAR(150)"},
}


def _add_missing_columns() -> None:
    with engine.begin() as connection:
        inspector = inspect(connection)
        tables = set(inspector.get_table_names())
        for table, columns in ADDED_COLUMNS.items():
            if table not in tables:
                continue  # create_all() makes a missing table with every column already
            existing = {column["name"] for column in inspector.get_columns(table)}
            for name, definition in columns.items():
                if name not in existing:
                    connection.exec_driver_sql(f"ALTER TABLE {table} ADD COLUMN {name} {definition}")


def _add_missing_history() -> None:
    """Orders placed before tracking existed get their "placed" entry. The times
    of their later status changes were never recorded, so none are made up."""
    with engine.begin() as connection:
        connection.exec_driver_sql(
            "INSERT INTO order_status_history (order_id, status, updated_at, description) "
            "SELECT id, 'pending', created_at, 'Your order has been placed.' FROM orders "
            "WHERE created_at IS NOT NULL AND id NOT IN (SELECT order_id FROM order_status_history)"
        )


def init_db() -> None:
    Base.metadata.create_all(engine)
    _add_missing_columns()
    _add_missing_history()


if __name__ == "__main__":
    init_db()
    print(f"Database ready: {engine.url.database}")
