from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

import jwt
import pytest

from app.config import settings
from app.database import SessionLocal
from app.models import User
from app.seed import seed

ADDRESS = {"shipping_address": "Village Road, Bhopal"}


def add(client, headers, product_id, quantity):
    return client.post("/api/cart/items", json={"product_id": product_id, "quantity": quantity}, headers=headers)


def stock_of(client, product_id):
    return client.get(f"/api/products/{product_id}").json()["stock"]


# --- Auth ---
def test_register_and_login(client, customer):
    me = client.get("/api/auth/me", headers=customer).json()
    assert me["email"] == "farmer@example.com" and me["role"] == "customer"
    assert "password_hash" not in me
    with SessionLocal() as db:
        assert db.get(User, me["id"]).password_hash.startswith("$2b$")


def test_register_cannot_choose_role(client):
    body = {"name": "X", "email": "X@Example.com", "password": "password123", "role": "admin"}
    response = client.post("/api/auth/register", json=body)
    assert response.json()["role"] == "customer"
    assert response.json()["email"] == "x@example.com"
    assert client.post("/api/auth/register", json=body).status_code == 409


@pytest.mark.parametrize("change", [{"email": "bad"}, {"password": "short"}, {"password": "x" * 73}, {"name": " "}])
def test_register_validation(client, change):
    body = {"name": "X", "email": "x@example.com", "password": "password123"} | change
    assert client.post("/api/auth/register", json=body).status_code == 422


def test_bad_logins(client, customer):
    for email, password in [("farmer@example.com", "wrong"), ("no@example.com", "wrong"), ("a@b.c", "x" * 200)]:
        response = client.post("/api/auth/login", data={"username": email, "password": password})
        assert response.status_code == 401


def test_admin_login(client, customer):
    ok = client.post("/api/auth/admin/login", data={"username": "admin@example.com", "password": "admin-password"})
    assert ok.status_code == 200
    no = client.post("/api/auth/admin/login", data={"username": "farmer@example.com", "password": "password123"})
    assert no.status_code == 403


def test_bad_tokens(client):
    def token(key, minutes):
        exp = datetime.now(timezone.utc) + timedelta(minutes=minutes)
        return jwt.encode({"sub": "1", "exp": exp}, key, algorithm="HS256")

    expired, forged = token(settings.secret_key, -1), token("another-key-that-is-long-enough-12345", 5)
    for value in ("garbage", expired, forged):
        assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {value}"}).status_code == 401


def test_permissions(client, customer, ids):
    pid = ids["Wheat Seeds"]
    admin_calls = [
        ("POST", "/api/products"),
        ("PATCH", f"/api/products/{pid}"),
        ("PATCH", f"/api/products/{pid}/stock"),
        ("DELETE", f"/api/products/{pid}"),
        ("POST", "/api/categories"),
        ("POST", "/api/sellers"),
        ("GET", "/api/orders/all"),
        ("PATCH", "/api/orders/1/status"),
    ]
    for method, url in admin_calls:
        assert client.request(method, url).status_code == 401, url
        assert client.request(method, url, headers=customer).status_code == 403, url
    for method, url in [("GET", "/api/cart"), ("POST", "/api/orders"), ("GET", "/api/orders")]:
        assert client.request(method, url).status_code == 401, url


# --- Products ---
def test_seed_data_and_reseeding(client):
    with SessionLocal() as db:
        seed(db)
    items = client.get("/api/products").json()["items"]
    assert [(p["name"], p["seller"]["name"], p["price"], p["stock"]) for p in items] == [
        ("Wheat Seeds", "Seller A", 500, 10),
        ("Urea Fertilizer", "Seller B", 300, 5),
        ("Mustard Seeds", "Seller A", 700, 0),
    ]
    assert items[0]["created_at"].endswith("Z")


def test_product_crud(client, admin, ids):
    category = client.post("/api/categories", json={"name": "Tools"}, headers=admin).json()
    seller = client.post("/api/sellers", json={"name": "Seller C"}, headers=admin).json()
    body = {
        "name": "Sickle",
        "description": "Hand tool",
        "image_url": "https://example.com/sickle.png",
        "price": 149.99,
        "stock": 3,
        "category_id": category["id"],
        "seller_id": seller["id"],
    }
    response = client.post("/api/products", json=body, headers=admin)
    assert response.status_code == 201
    product = response.json()
    assert product["price"] == 149.99 and product["category"] == category and product["seller"] == seller
    url = f"/api/products/{product['id']}"

    updated = client.patch(url, json={"price": 99.5}, headers=admin).json()
    assert updated["price"] == 99.5 and updated["name"] == "Sickle" and updated["stock"] == 3
    assert client.patch(f"{url}/stock", json={"stock": 8}, headers=admin).json()["stock"] == 8
    assert client.delete(url, headers=admin).status_code == 204
    assert client.get(url).status_code == 404


def test_product_validation(client, admin, ids):
    url = f"/api/products/{ids['Wheat Seeds']}"
    for bad in ({"price": 0}, {"price": -5}, {"price": 1.234}, {"stock": -1}, {"name": ""}, {"price": None},
                {"image_url": "javascript:alert(1)"}):
        assert client.patch(url, json=bad, headers=admin).status_code == 422, bad
    assert client.patch(url, json={"category_id": 999}, headers=admin).status_code == 404
    assert client.patch(f"{url}/stock", json={"stock": -1}, headers=admin).status_code == 422
    assert client.get(f"/api/products/{10**30}").status_code == 422


def test_search_and_filter(client):
    def names(**params):
        return [p["name"] for p in client.get("/api/products", params=params).json()["items"]]

    seeds = next(c["id"] for c in client.get("/api/categories").json() if c["name"] == "Seeds")
    assert names(search="wheat") == ["Wheat Seeds"]
    assert names(search="nitrogen") == ["Urea Fertilizer"]
    assert names(search="%") == []
    assert names(category_id=seeds) == ["Wheat Seeds", "Mustard Seeds"]
    assert names(category_id=seeds, search="mustard") == ["Mustard Seeds"]
    page = client.get("/api/products", params={"limit": 1, "skip": 1}).json()
    assert page["total"] == 3 and page["items"][0]["name"] == "Urea Fertilizer"


# --- Cart ---
def test_cart_totals_match_spec_and_group_by_seller(client, customer, ids):
    add(client, customer, ids["Wheat Seeds"], 2)
    cart = add(client, customer, ids["Urea Fertilizer"], 1).json()
    assert (cart["subtotal"], cart["gst_amount"], cart["total"]) == (1300, 234, 1534)
    assert [(g["seller_name"], g["subtotal"]) for g in cart["sellers"]] == [("Seller A", 1000), ("Seller B", 300)]


def test_cart_stock_rules(client, customer, ids):
    wheat = ids["Wheat Seeds"]
    for quantity in (0, -1):
        assert add(client, customer, wheat, quantity).status_code == 422
    assert add(client, customer, wheat, 11).status_code == 409
    assert add(client, customer, ids["Mustard Seeds"], 1).status_code == 409
    assert add(client, customer, 999, 1).status_code == 404
    assert add(client, customer, wheat, 6).status_code == 201
    assert add(client, customer, wheat, 5).status_code == 409  # 6 + 5 > 10

    url = f"/api/cart/items/{wheat}"
    assert client.put(url, json={"quantity": -1}, headers=customer).status_code == 422
    assert client.put(url, json={"quantity": 11}, headers=customer).status_code == 409
    assert client.put(url, json={"quantity": 10}, headers=customer).json()["subtotal"] == 5000


def test_cart_remove_and_clear(client, customer, make_customer, ids):
    other = make_customer("other@example.com")
    for headers in (customer, other):
        add(client, headers, ids["Wheat Seeds"], 1)
        add(client, headers, ids["Urea Fertilizer"], 1)
    url = f"/api/cart/items/{ids['Wheat Seeds']}"
    assert client.delete(url, headers=customer).json()["subtotal"] == 300
    assert client.delete(url, headers=customer).status_code == 404
    assert client.delete("/api/cart", headers=customer).json() == {
        "sellers": [], "discount": 0, "subtotal": 0, "gst_amount": 0, "total": 0
    }
    assert client.get("/api/cart", headers=other).json()["subtotal"] == 800


# --- Orders ---
def test_order_ignores_client_prices_and_updates_stock(client, customer, ids):
    add(client, customer, ids["Wheat Seeds"], 2)
    add(client, customer, ids["Urea Fertilizer"], 1)
    fake = ADDRESS | {"subtotal": 1, "gst_amount": 0, "total": 1}
    response = client.post("/api/orders", json=fake, headers=customer)
    assert response.status_code == 201
    order = response.json()
    assert (order["subtotal"], order["gst_amount"], order["total"]) == (1300, 234, 1534)
    assert order["status"] == "pending" and len(order["sellers"]) == 2
    assert stock_of(client, ids["Wheat Seeds"]) == 8
    assert stock_of(client, ids["Urea Fertilizer"]) == 4
    assert client.get("/api/cart", headers=customer).json()["sellers"] == []
    assert client.get(f"/api/orders/{order['id']}", headers=customer).json() == order
    assert client.get("/api/orders", headers=customer).json() == [order]
    assert client.post("/api/orders", json=ADDRESS, headers=customer).status_code == 400  # empty cart


def test_gst_rounds_to_paise(client, admin, customer, ids):
    client.patch(f"/api/products/{ids['Wheat Seeds']}", json={"price": 0.25}, headers=admin)
    cart = add(client, customer, ids["Wheat Seeds"], 1).json()
    assert (cart["gst_amount"], cart["total"]) == (0.05, 0.3)  # 0.045 rounds up


def test_failed_order_changes_nothing(client, admin, customer, ids):
    wheat, urea = ids["Wheat Seeds"], ids["Urea Fertilizer"]
    add(client, customer, wheat, 2)
    add(client, customer, urea, 5)
    client.patch(f"/api/products/{urea}/stock", json={"stock": 1}, headers=admin)
    response = client.post("/api/orders", json=ADDRESS, headers=customer)
    assert response.status_code == 409 and "Urea" in response.json()["detail"]
    assert stock_of(client, wheat) == 10 and stock_of(client, urea) == 1
    assert client.get("/api/orders", headers=customer).json() == []
    assert client.get("/api/cart", headers=customer).json()["subtotal"] == 2500


def test_order_history_survives_product_changes(client, admin, customer, ids):
    wheat = ids["Wheat Seeds"]
    add(client, customer, wheat, 1)
    order = client.post("/api/orders", json=ADDRESS, headers=customer).json()
    client.patch(f"/api/products/{wheat}", json={"price": 999, "name": "New"}, headers=admin)
    assert client.get(f"/api/orders/{order['id']}", headers=customer).json() == order
    assert client.delete(f"/api/products/{wheat}", headers=admin).status_code == 204
    line = client.get(f"/api/orders/{order['id']}", headers=customer).json()["sellers"][0]["items"][0]
    assert line["product_id"] is None and line["product_name"] == "Wheat Seeds" and line["unit_price"] == 500


def test_order_access(client, admin, customer, make_customer, ids):
    add(client, customer, ids["Wheat Seeds"], 1)
    url = f"/api/orders/{client.post('/api/orders', json=ADDRESS, headers=customer).json()['id']}"
    other = make_customer("other@example.com")
    assert client.get(url, headers=other).status_code == 404
    assert client.get("/api/orders", headers=other).json() == []
    assert client.get(url, headers=admin).status_code == 200
    assert len(client.get("/api/orders/all", headers=admin).json()) == 1
    assert client.get("/api/orders/all", params={"status": "shipped"}, headers=admin).json() == []


def test_order_status_flow(client, admin, customer, ids):
    wheat = ids["Wheat Seeds"]

    def new_order():
        add(client, customer, wheat, 2)
        return f"/api/orders/{client.post('/api/orders', json=ADDRESS, headers=customer).json()['id']}/status"

    def set_status(url, value):
        return client.patch(url, json={"status": value}, headers=admin)

    url = new_order()
    assert set_status(url, "delivered").status_code == 409
    assert set_status(url, "nonsense").status_code == 422
    for value in ("confirmed", "processing", "shipped", "out_for_delivery", "delivered"):
        assert set_status(url, value).json()["status"] == value
    assert set_status(url, "cancelled").status_code == 409

    url = new_order()
    assert stock_of(client, wheat) == 6
    assert set_status(url, "cancelled").json()["status"] == "cancelled"
    assert stock_of(client, wheat) == 8
    assert set_status(url, "cancelled").status_code == 409
    assert stock_of(client, wheat) == 8


def test_simultaneous_checkouts(client, make_customer, ids):
    """Double-clicks create one order, and stock is never oversold."""
    urea = ids["Urea Fertilizer"]
    buyers = [make_customer(f"buyer{n}@example.com") for n in range(3)]
    for buyer in buyers:
        add(client, buyer, urea, 2)  # 6 wanted in total, 5 in stock
    with ThreadPoolExecutor(6) as pool:
        codes = list(
            pool.map(lambda h: client.post("/api/orders", json=ADDRESS, headers=h).status_code, buyers * 2)
        )
    assert codes.count(201) == 2, codes
    assert 500 not in codes
    assert stock_of(client, urea) == 1


def test_manage_categories_and_sellers(client, admin, customer, ids):
    for kind, label in (("categories", "Category"), ("sellers", "Seller")):
        seeded = {r["name"]: r["id"] for r in client.get(f"/api/{kind}").json()}
        used_id = next(iter(seeded.values()))

        # Only admins may change them.
        assert client.patch(f"/api/{kind}/{used_id}", json={"name": "X"}, headers=customer).status_code == 403
        assert client.delete(f"/api/{kind}/{used_id}", headers=customer).status_code == 403
        assert client.delete(f"/api/{kind}/{used_id}").status_code == 401

        new = client.post(f"/api/{kind}", json={"name": "Temp"}, headers=admin).json()
        url = f"/api/{kind}/{new['id']}"
        assert client.patch(url, json={"name": "  Renamed  "}, headers=admin).json()["name"] == "Renamed"
        assert client.patch(url, json={"name": "Renamed"}, headers=admin).status_code == 200  # own name is fine
        taken = next(iter(seeded))
        assert client.patch(url, json={"name": taken}, headers=admin).status_code == 409
        assert client.patch(url, json={"name": " "}, headers=admin).status_code == 422
        assert client.patch(f"/api/{kind}/9999", json={"name": "Nope"}, headers=admin).status_code == 404

        # In use by a product: refused. Unused: deleted.
        response = client.delete(f"/api/{kind}/{used_id}", headers=admin)
        assert response.status_code == 409 and label in response.json()["detail"]
        assert client.delete(url, headers=admin).status_code == 204
        assert client.delete(url, headers=admin).status_code == 404
        assert "Renamed" not in [r["name"] for r in client.get(f"/api/{kind}").json()]


def test_seller_in_past_orders_cannot_be_deleted(client, admin, customer, ids):
    urea = client.get(f"/api/products/{ids['Urea Fertilizer']}").json()
    add(client, customer, urea["id"], 1)
    order = client.post("/api/orders", json=ADDRESS, headers=customer).json()
    assert client.delete(f"/api/products/{urea['id']}", headers=admin).status_code == 204

    seller_url = f"/api/sellers/{urea['seller']['id']}"
    assert client.delete(seller_url, headers=admin).status_code == 409
    # Renaming the seller does not rewrite history.
    assert client.patch(seller_url, json={"name": "Seller B Ltd"}, headers=admin).status_code == 200
    saved = client.get(f"/api/orders/{order['id']}", headers=customer).json()
    assert saved["sellers"][0]["seller_name"] == "Seller B"


def test_orders_show_the_customer(client, admin, customer, ids):
    add(client, customer, ids["Wheat Seeds"], 1)
    client.post("/api/orders", json=ADDRESS, headers=customer)
    order = client.get("/api/orders/all", headers=admin).json()[0]
    assert (order["customer_name"], order["customer_email"]) == ("Farmer", "farmer@example.com")
