"""Saved delivery addresses: /api/addresses, checkout with one, and the admin view."""

import pytest
from sqlalchemy import create_engine, inspect

from app import init_db as init_db_module
from app.services.addresses import MAX_ADDRESSES

HOME = {
    "full_name": "Ravi Kumar",
    "phone": "9876543210",
    "house_number": "12-B",
    "street": "Mandi Road, Arera Colony",
    "landmark": "Near the grain market",
    "city": "Bhopal",
    "state": "Madhya Pradesh",
    "pincode": "462016",
    "address_type": "home",
}
OFFICE = HOME | {"house_number": "Shop 4", "street": "Station Road", "landmark": None, "address_type": "office"}


def save(client, headers, body=HOME, **changes):
    response = client.post("/api/addresses", json=body | changes, headers=headers)
    assert response.status_code == 201, response.text
    return response.json()


def listed(client, headers):
    return client.get("/api/addresses", headers=headers).json()


def test_addresses_require_login(client):
    for method, url in [
        ("get", "/api/addresses"),
        ("post", "/api/addresses"),
        ("put", "/api/addresses/1"),
        ("delete", "/api/addresses/1"),
        ("put", "/api/addresses/1/default"),
    ]:
        assert getattr(client, method)(url).status_code == 401, url


def test_add_edit_and_delete(client, customer):
    assert listed(client, customer) == []
    address = save(client, customer, full_name="  Ravi Kumar  ", landmark="   ")
    assert address["full_name"] == "Ravi Kumar" and address["landmark"] is None
    assert address["is_default"] is True  # the first address always is
    assert listed(client, customer) == [address]

    url = f"/api/addresses/{address['id']}"
    edited = client.put(url, json=OFFICE | {"city": "Indore", "pincode": "452001"}, headers=customer)
    assert edited.status_code == 200
    assert (edited.json()["city"], edited.json()["address_type"], edited.json()["is_default"]) == ("Indore", "office", True)
    assert listed(client, customer) == [edited.json()]

    assert client.delete(url, headers=customer).status_code == 204
    assert listed(client, customer) == []
    assert client.delete(url, headers=customer).status_code == 404


@pytest.mark.parametrize(
    "change",
    [
        {"phone": "98765"},
        {"phone": "1234567890"},  # mobile numbers start with 6-9
        {"phone": "+919876543210"},
        {"phone": "98765abcde"},
        {"pincode": "4620"},
        {"pincode": "062016"},
        {"pincode": "46201a"},
        {"full_name": "   "},
        {"house_number": ""},
        {"street": "x" * 101},
        {"city": None},
        {"state": ""},
        {"address_type": "farm"},
    ],
)
def test_address_validation(client, customer, change):
    assert client.post("/api/addresses", json=HOME | change, headers=customer).status_code == 422
    address = save(client, customer)
    assert client.put(f"/api/addresses/{address['id']}", json=HOME | change, headers=customer).status_code == 422


def test_only_one_default(client, customer):
    first = save(client, customer)
    second = save(client, customer, OFFICE)
    assert second["is_default"] is False
    third = save(client, customer, OFFICE, is_default=True)

    def defaults():
        return [a["id"] for a in listed(client, customer) if a["is_default"]]

    assert defaults() == [third["id"]]
    assert [a["id"] for a in listed(client, customer)] == [third["id"], second["id"], first["id"]]  # default first

    response = client.put(f"/api/addresses/{first['id']}/default", headers=customer)
    assert response.status_code == 200 and response.json()["is_default"] is True
    assert defaults() == [first["id"]]

    # Editing with is_default moves the default; false leaves it where it is.
    assert client.put(f"/api/addresses/{second['id']}", json=OFFICE | {"is_default": True}, headers=customer).status_code == 200
    assert defaults() == [second["id"]]
    assert client.put(f"/api/addresses/{second['id']}", json=OFFICE | {"is_default": False}, headers=customer).status_code == 200
    assert defaults() == [second["id"]]

    # Deleting the default passes it to the newest address left.
    assert client.delete(f"/api/addresses/{second['id']}", headers=customer).status_code == 204
    assert defaults() == [third["id"]]
    assert client.delete(f"/api/addresses/{first['id']}", headers=customer).status_code == 204
    assert defaults() == [third["id"]]


def test_customers_cannot_touch_each_others_addresses(client, customer, make_customer):
    address = save(client, customer)
    other = make_customer("other@example.com")
    mine = save(client, other, OFFICE)
    url = f"/api/addresses/{address['id']}"

    assert listed(client, other) == [mine]
    assert client.put(url, json=OFFICE, headers=other).status_code == 404
    assert client.put(f"{url}/default", headers=other).status_code == 404
    assert client.delete(url, headers=other).status_code == 404
    # user_id in the body is ignored: the address goes to whoever is signed in.
    assert save(client, other, user_id=address["user_id"])["user_id"] == mine["user_id"]
    assert listed(client, customer) == [address]
    assert listed(client, other)[0]["is_default"] is True  # each customer has their own default


def test_address_limit(client, customer):
    for _ in range(MAX_ADDRESSES):
        save(client, customer)
    assert client.post("/api/addresses", json=HOME, headers=customer).status_code == 409


def test_order_keeps_a_copy_of_the_address(client, customer, make_customer, ids):
    address = save(client, customer)
    cart_item = {"product_id": ids["Wheat Seeds"], "quantity": 1}
    assert client.post("/api/cart/items", json=cart_item, headers=customer).status_code == 201

    # Checkout needs exactly one of address_id / shipping_address, and the address must be yours.
    other = make_customer("other@example.com")
    theirs = save(client, other, OFFICE)
    for body in [{}, {"address_id": address["id"], "shipping_address": "Village Road, Bhopal"}]:
        assert client.post("/api/orders", json=body, headers=customer).status_code == 422
    assert client.post("/api/orders", json={"address_id": theirs["id"]}, headers=customer).status_code == 404
    assert client.post("/api/orders", json={"address_id": 9999}, headers=customer).status_code == 404

    response = client.post("/api/orders", json={"address_id": address["id"]}, headers=customer)
    assert response.status_code == 201, response.text
    order = response.json()
    assert order["shipping_details"] == HOME
    assert order["shipping_address"] == (
        "Ravi Kumar, +91 9876543210\n12-B, Mandi Road, Arera Colony\nLandmark: Near the grain market\n"
        "Bhopal, Madhya Pradesh - 462016"
    )

    # Editing and then deleting the saved address leaves the order as it was.
    url = f"/api/addresses/{address['id']}"
    assert client.put(url, json=OFFICE | {"city": "Indore"}, headers=customer).status_code == 200
    assert client.get(f"/api/orders/{order['id']}", headers=customer).json() == order
    assert client.delete(url, headers=customer).status_code == 204
    assert client.get("/api/orders", headers=customer).json() == [order]

    # A typed-in address still works and has no structured copy.
    assert client.post("/api/cart/items", json=cart_item, headers=customer).status_code == 201
    typed = client.post("/api/orders", json={"shipping_address": "Village Road, Bhopal"}, headers=customer).json()
    assert typed["shipping_address"] == "Village Road, Bhopal" and typed["shipping_details"] is None


def test_admin_sees_customer_and_order_addresses(client, admin, customer, make_customer, ids):
    address = save(client, customer)
    save(client, customer, OFFICE)
    customer_id = address["user_id"]
    url = f"/api/admin/customers/{customer_id}/addresses"

    assert client.get(url).status_code == 401
    assert client.get(url, headers=customer).status_code == 403
    assert client.get(url, headers=make_customer("other@example.com")).status_code == 403
    assert client.get(url, headers=admin).json() == listed(client, customer)
    assert client.get("/api/admin/customers/9999/addresses", headers=admin).status_code == 404
    # Admins manage only their own address book through /api/addresses.
    assert listed(client, admin) == []
    assert client.delete(f"/api/addresses/{address['id']}", headers=admin).status_code == 404

    assert client.post("/api/cart/items", json={"product_id": ids["Wheat Seeds"], "quantity": 1}, headers=customer).status_code == 201
    order = client.post("/api/orders", json={"address_id": address["id"]}, headers=customer).json()
    for found in (
        client.get(f"/api/orders/{order['id']}", headers=admin).json(),
        client.get("/api/admin/orders", headers=admin).json()["items"][0],
        client.get(f"/api/admin/customers/{customer_id}", headers=admin).json()["orders"][0],
    ):
        assert found["shipping_details"] == HOME and found["shipping_address"].startswith("Ravi Kumar, +91 9876543210")


def test_init_db_adds_the_order_snapshot_column(tmp_path, monkeypatch):
    """A database created before saved addresses existed gains the new column and table."""
    old = create_engine(f"sqlite:///{(tmp_path / 'old.db').as_posix()}")
    with old.begin() as connection:
        connection.exec_driver_sql(
            "CREATE TABLE orders (id INTEGER PRIMARY KEY, user_id INTEGER, status VARCHAR(20), "
            "shipping_address VARCHAR(500), subtotal INTEGER, gst_amount INTEGER, total INTEGER, created_at DATETIME)"
        )
        connection.exec_driver_sql("INSERT INTO orders (id, shipping_address) VALUES (1, 'Village Road, Bhopal')")
    monkeypatch.setattr(init_db_module, "engine", old)
    init_db_module.init_db()

    inspector = inspect(old)
    assert "shipping_details" in {column["name"] for column in inspector.get_columns("orders")}
    assert inspector.has_table("addresses")
    with old.connect() as connection:
        assert connection.exec_driver_sql("SELECT shipping_address, shipping_details FROM orders").one() == (
            "Village Road, Bhopal",
            None,
        )
