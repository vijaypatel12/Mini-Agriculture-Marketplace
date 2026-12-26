"""Admin panel API: /api/admin/*, product activation, image uploads, login throttling."""

from sqlalchemy import create_engine, inspect

from app import init_db as init_db_module
from app.config import settings
from app.routers.auth import MAX_FAILURES

ADDRESS = {"shipping_address": "Village Road, Bhopal"}
PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32


def buy(client, headers, product_id, quantity=1):
    body = {"product_id": product_id, "quantity": quantity}
    assert client.post("/api/cart/items", json=body, headers=headers).status_code == 201
    response = client.post("/api/orders", json=ADDRESS, headers=headers)
    assert response.status_code == 201, response.text
    return response.json()


def set_status(client, admin, order_id, status):
    return client.patch(f"/api/orders/{order_id}/status", json={"status": status}, headers=admin)


def test_admin_routes_require_an_admin(client, customer):
    routes = [
        ("get", "/api/admin/dashboard"),
        ("get", "/api/admin/products"),
        ("get", "/api/admin/categories"),
        ("get", "/api/admin/sellers"),
        ("get", "/api/admin/orders"),
        ("get", "/api/admin/orders/by-seller"),
        ("get", "/api/admin/customers"),
        ("get", "/api/admin/customers/1"),
        ("post", "/api/admin/uploads/product-image"),
    ]
    for method, url in routes:
        assert getattr(client, method)(url).status_code == 401, url
        assert getattr(client, method)(url, headers=customer).status_code == 403, url


def test_dashboard(client, admin, customer, make_customer, ids):
    first = buy(client, customer, ids["Wheat Seeds"], 2)  # 1000 + 18% = 1180
    second = buy(client, make_customer("b@example.com"), ids["Urea Fertilizer"], 1)  # 354
    assert set_status(client, admin, second["id"], "cancelled").status_code == 200

    data = client.get("/api/admin/dashboard?days=7", headers=admin).json()
    assert data["stats"] == {
        "total_products": 3,
        "active_products": 3,
        "total_orders": 2,
        "total_customers": 2,  # the admin is not a customer
        "total_sellers": 2,
        "total_revenue": 1180.0,  # the cancelled order is left out
        "low_stock_products": 2,  # Urea (5, restocked by the cancel) and Mustard (0)
    }
    assert [o["id"] for o in data["recent_orders"]] == [second["id"], first["id"]]
    assert data["recent_orders"][1]["customer_email"] == "farmer@example.com"
    assert [p["name"] for p in data["low_stock"]] == ["Mustard Seeds", "Urea Fertilizer"]
    assert len(data["recent_products"]) == 3
    assert {s["status"]: s["count"] for s in data["order_status"]} == {
        "pending": 1, "confirmed": 0, "processing": 0, "shipped": 0, "out_for_delivery": 0, "delivered": 0, "cancelled": 1,
    }
    assert len(data["sales"]) == 7
    assert data["sales"][-1]["orders"] == 1 and data["sales"][-1]["revenue"] == 1180.0
    assert sum(day["orders"] for day in data["sales"][:-1]) == 0


def test_deactivated_products_are_hidden_from_customers(client, admin, customer, ids):
    wheat = ids["Wheat Seeds"]
    url = f"/api/products/{wheat}"
    assert client.post("/api/cart/items", json={"product_id": wheat, "quantity": 1}, headers=customer).status_code == 201

    assert client.patch(url, json={"is_active": False}, headers=admin).json()["is_active"] is False
    assert client.get(url).status_code == 404
    assert wheat not in [p["id"] for p in client.get("/api/products").json()["items"]]
    assert client.get("/api/products").json()["total"] == 2
    # Not buyable, even though it was already in the cart.
    assert client.post("/api/cart/items", json={"product_id": wheat, "quantity": 1}, headers=customer).status_code == 404
    response = client.post("/api/orders", json=ADDRESS, headers=customer)
    assert response.status_code == 409 and "no longer available" in response.json()["detail"]
    assert client.get("/api/admin/products", headers=admin).json()["total"] == 3

    # The admin still sees and can re-activate it.
    inactive = client.get("/api/admin/products?active=false", headers=admin).json()
    assert [p["id"] for p in inactive["items"]] == [wheat]
    assert client.patch(url, json={"is_active": True}, headers=admin).status_code == 200
    assert client.post("/api/orders", json=ADDRESS, headers=customer).status_code == 201


def test_admin_product_filters(client, admin, ids):
    def names(query):
        page = client.get(f"/api/admin/products?{query}", headers=admin).json()
        assert page["total"] == len(page["items"])
        return sorted(p["name"] for p in page["items"])

    sellers = {s["name"]: s for s in client.get("/api/admin/sellers", headers=admin).json()}
    assert sellers["Seller A"]["product_count"] == 2 and sellers["Seller B"]["product_count"] == 1
    categories = {c["name"]: c for c in client.get("/api/admin/categories", headers=admin).json()}
    assert categories["Seeds"]["product_count"] == 2

    assert names(f"seller_id={sellers['Seller A']['id']}") == ["Mustard Seeds", "Wheat Seeds"]
    assert names(f"category_id={categories['Fertilizers']['id']}") == ["Urea Fertilizer"]
    assert names("search=wheat") == ["Wheat Seeds"]
    assert names("low_stock=true") == ["Mustard Seeds", "Urea Fertilizer"]
    assert names("active=true&search=seeds&low_stock=true") == ["Mustard Seeds"]
    page = client.get("/api/admin/products?limit=1&skip=1", headers=admin).json()
    assert page["total"] == 3 and len(page["items"]) == 1


def test_seller_contact_details(client, admin):
    body = {"name": "Kisan Traders", "email": "Sales@Kisan.example", "phone": "+91 98765 43210", "address": "Indore"}
    created = client.post("/api/sellers", json=body, headers=admin)
    assert created.status_code == 201
    url = f"/api/sellers/{created.json()['id']}"

    def saved():
        return next(s for s in client.get("/api/admin/sellers", headers=admin).json() if s["name"] == "Kisan Traders")

    assert (saved()["email"], saved()["phone"], saved()["address"]) == ("sales@kisan.example", "+91 98765 43210", "Indore")
    # A partial update leaves the other fields alone; null clears a contact field.
    assert client.patch(url, json={"phone": None}, headers=admin).status_code == 200
    assert saved()["phone"] is None and saved()["address"] == "Indore"
    for bad in ({"email": "nope"}, {"phone": "call me"}, {"name": None}):
        assert client.patch(url, json=bad, headers=admin).status_code == 422, bad
    # Contact details are not in the public list.
    assert all(set(s) == {"id", "name"} for s in client.get("/api/sellers").json())


def test_admin_orders_search_filter_and_seller_grouping(client, admin, customer, make_customer, ids):
    ravi = make_customer("ravi@example.com")
    first = buy(client, customer, ids["Wheat Seeds"], 2)  # Seller A, 1000
    assert client.post("/api/cart/items", json={"product_id": ids["Wheat Seeds"], "quantity": 1}, headers=ravi).status_code == 201
    second = buy(client, ravi, ids["Urea Fertilizer"], 2)  # Seller A 500 + Seller B 600
    third = buy(client, ravi, ids["Urea Fertilizer"], 1)  # Seller B 300, cancelled below
    assert set_status(client, admin, third["id"], "cancelled").status_code == 200
    assert set_status(client, admin, first["id"], "confirmed").status_code == 200

    def found(query=""):
        page = client.get(f"/api/admin/orders?{query}", headers=admin).json()
        assert page["total"] == len(page["items"])
        return [o["id"] for o in page["items"]]

    assert found() == [third["id"], second["id"], first["id"]]
    assert found("search=ravi@") == [third["id"], second["id"]]
    assert found("search=FARMER@example") == [first["id"]]
    assert found(f"search=%23{second['id']}") == [second["id"]]
    assert found("search=100%25") == []  # % is not a wildcard
    assert found("status=confirmed") == [first["id"]]
    assert found("status=cancelled&search=farmer@") == []
    sellers = {s["name"]: s["id"] for s in client.get("/api/sellers").json()}
    assert found(f"seller_id={sellers['Seller B']}") == [third["id"], second["id"]]
    assert found(f"seller_id={sellers['Seller A']}&status=pending") == [second["id"]]
    page = client.get("/api/admin/orders?limit=1&skip=1", headers=admin).json()
    assert page["total"] == 3 and [o["id"] for o in page["items"]] == [second["id"]]
    assert client.get("/api/admin/orders?status=bogus", headers=admin).status_code == 422

    grouped = client.get("/api/admin/orders/by-seller", headers=admin).json()
    assert grouped == [
        {"seller_id": sellers["Seller A"], "seller_name": "Seller A", "order_count": 2, "units_sold": 3, "revenue": 1500.0},
        {"seller_id": sellers["Seller B"], "seller_name": "Seller B", "order_count": 1, "units_sold": 2, "revenue": 600.0},
    ]


def test_customers(client, admin, customer, make_customer, ids):
    make_customer("ravi@example.com")
    first = buy(client, customer, ids["Wheat Seeds"], 1)  # 590
    second = buy(client, customer, ids["Urea Fertilizer"], 1)  # 354, cancelled below
    assert set_status(client, admin, second["id"], "cancelled").status_code == 200

    page = client.get("/api/admin/customers", headers=admin).json()
    assert page["total"] == 2
    assert [(c["email"], c["order_count"], c["total_spent"]) for c in page["items"]] == [
        ("ravi@example.com", 0, 0.0),
        ("farmer@example.com", 2, 590.0),
    ]
    assert "password_hash" not in page["items"][0]
    searched = client.get("/api/admin/customers?search=RAVI", headers=admin).json()
    assert searched["total"] == 1 and searched["items"][0]["email"] == "ravi@example.com"
    assert client.get("/api/admin/customers?search=admin", headers=admin).json()["total"] == 0

    farmer_id = page["items"][1]["id"]
    detail = client.get(f"/api/admin/customers/{farmer_id}", headers=admin).json()
    assert detail["order_count"] == 2 and detail["total_spent"] == 590.0
    assert [o["id"] for o in detail["orders"]] == [second["id"], first["id"]]
    assert detail["orders"][1]["sellers"][0]["items"][0]["product_name"] == "Wheat Seeds"

    admin_id = client.get("/api/auth/me", headers=admin).json()["id"]
    assert client.get(f"/api/admin/customers/{admin_id}", headers=admin).status_code == 404
    assert client.get("/api/admin/customers/9999", headers=admin).status_code == 404


def test_product_image_upload(client, admin, ids):
    upload = lambda data, name="photo.png": client.post(  # noqa: E731
        "/api/admin/uploads/product-image", files={"file": (name, data, "image/png")}, headers=admin
    )
    # The type is decided from the bytes, not the name or the declared type.
    assert upload(b"<script>alert(1)</script>").status_code == 415
    assert upload(b"MZ" + b"\x00" * 64, "photo.png").status_code == 415
    assert upload(PNG + b"\x00" * (5 * 1024 * 1024)).status_code == 413

    response = upload(PNG, "../../evil.html")
    assert response.status_code == 201
    url = response.json()["url"]
    assert url.startswith("/api/uploads/products/") and url.endswith(".png") and "evil" not in url
    path = settings.upload_dir / "products" / url.rsplit("/", 1)[1]
    assert path.read_bytes() == PNG
    assert client.get(url).content == PNG

    product_url = f"/api/products/{ids['Wheat Seeds']}"
    assert client.patch(product_url, json={"image_url": url}, headers=admin).json()["image_url"] == url
    # Replacing or removing the image deletes the old file once nothing uses it.
    second = upload(PNG).json()["url"]
    client.patch(f"/api/products/{ids['Mustard Seeds']}", json={"image_url": url}, headers=admin)
    client.patch(product_url, json={"image_url": second}, headers=admin)
    assert path.exists()  # Mustard Seeds still uses it
    client.patch(f"/api/products/{ids['Mustard Seeds']}", json={"image_url": None}, headers=admin)
    assert not path.exists()
    second_path = settings.upload_dir / "products" / second.rsplit("/", 1)[1]
    assert client.delete(product_url, headers=admin).status_code == 204
    assert not second_path.exists()


def test_repeated_failed_logins_are_blocked(client):
    good = {"username": "admin@example.com", "password": "admin-password"}
    bad = good | {"password": "wrong-password"}
    for _ in range(MAX_FAILURES):
        assert client.post("/api/auth/admin/login", data=bad).status_code == 401
    blocked = client.post("/api/auth/admin/login", data=good)
    assert blocked.status_code == 429 and int(blocked.headers["Retry-After"]) > 0
    assert client.post("/api/auth/login", data=good).status_code == 429


def test_old_databases_get_the_new_columns(tmp_path, monkeypatch):
    engine = create_engine(f"sqlite:///{(tmp_path / 'old.db').as_posix()}")
    with engine.begin() as connection:
        connection.exec_driver_sql("CREATE TABLE sellers (id INTEGER PRIMARY KEY, name VARCHAR(100), created_at DATETIME)")
        connection.exec_driver_sql("CREATE TABLE products (id INTEGER PRIMARY KEY, name VARCHAR(200), stock INTEGER)")
        connection.exec_driver_sql("INSERT INTO products (name, stock) VALUES ('Old product', 4)")
    monkeypatch.setattr(init_db_module, "engine", engine)
    init_db_module._add_missing_columns()
    init_db_module._add_missing_columns()  # running again changes nothing
    with engine.connect() as connection:
        assert {"email", "phone", "address"} <= {c["name"] for c in inspect(connection).get_columns("sellers")}
        assert connection.exec_driver_sql("SELECT is_active FROM products").scalar() == 1
    engine.dispose()
