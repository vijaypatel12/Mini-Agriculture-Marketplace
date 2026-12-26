"""Order tracking: timeline, status history, tracking details and permissions."""

from datetime import date, timedelta

import pytest
from sqlalchemy import text

from app import init_db as init_db_module
from app.database import engine

ADDRESS = {"shipping_address": "Village Road, Bhopal"}
FLOW = ["confirmed", "processing", "shipped", "out_for_delivery", "delivered"]


@pytest.fixture
def order(client, customer, ids):
    client.post("/api/cart/items", json={"product_id": ids["Wheat Seeds"], "quantity": 2}, headers=customer)
    client.post("/api/cart/items", json={"product_id": ids["Urea Fertilizer"], "quantity": 1}, headers=customer)
    return client.post("/api/orders", json=ADDRESS, headers=customer).json()


def put(client, headers, order_id, **body):
    return client.put(f"/api/admin/orders/{order_id}/status", json=body, headers=headers)


def track(client, headers, order_id):
    response = client.get(f"/api/orders/{order_id}/tracking", headers=headers)
    assert response.status_code == 200, response.text
    return response.json()


def test_new_order(client, customer, order):
    data = track(client, customer, order["id"])
    assert data["order_status"] == "pending" and data["status_label"] == "Order Placed"
    assert data["total"] == 1534 and data["sellers"][0]["items"][0]["quantity"] == 2
    assert [s["label"] for s in data["timeline"]] == [
        "Order Placed", "Confirmed", "Processing", "Shipped", "Out for Delivery", "Delivered",
    ]
    assert [s["state"] for s in data["timeline"]] == ["current"] + ["upcoming"] * 5
    assert [h["status"] for h in data["history"]] == ["pending"]
    assert date.fromisoformat(data["estimated_delivery"]) > date.today()
    mine = client.get("/api/orders/my-orders", headers=customer).json()
    assert [o["id"] for o in mine] == [order["id"]]


def test_every_change_is_saved(client, admin, customer, order):
    for status in FLOW:
        response = put(client, admin, order["id"], status=status)
        assert response.status_code == 200 and response.json()["order_status"] == status
    data = track(client, customer, order["id"])
    assert [h["status"] for h in reversed(data["history"])] == ["pending", *FLOW]
    assert all(s["state"] == "done" and s["updated_at"] for s in data["timeline"])
    assert data["shipped_at"] and data["delivered_at"] and data["next_statuses"] == []


def test_older_status_endpoint_also_saves_history(client, admin, customer, order):
    client.patch(f"/api/orders/{order['id']}/status", json={"status": "confirmed"}, headers=admin)
    assert len(track(client, customer, order["id"])["history"]) == 2


def test_invalid_changes_are_refused_and_not_recorded(client, admin, customer, order):
    for status in ("pending", "processing", "shipped", "out_for_delivery", "delivered"):
        # The tracking number sent along with a refused status must not be saved either.
        assert put(client, admin, order["id"], status=status, tracking_number="TRK123").status_code == 409, status
    assert put(client, admin, order["id"], status="bogus").status_code == 422
    assert put(client, admin, order["id"], status=None).status_code == 422
    assert put(client, admin, order["id"]).status_code == 400
    assert put(client, admin, 9999, status="confirmed").status_code == 404
    data = track(client, customer, order["id"])
    assert len(data["history"]) == 1 and data["tracking_number"] is None

    for status in FLOW[:3]:
        put(client, admin, order["id"], status=status)
    assert put(client, admin, order["id"], status="cancelled").status_code == 409  # already shipped


def test_tracking_number_and_estimate(client, admin, customer, order):
    later = (date.today() + timedelta(days=12)).isoformat()
    response = put(client, admin, order["id"], tracking_number=" DTDC-123456 ", estimated_delivery=later)
    assert response.status_code == 200
    data = track(client, customer, order["id"])
    assert data["tracking_number"] == "DTDC-123456" and data["estimated_delivery"] == later
    assert data["order_status"] == "pending" and len(data["history"]) == 1  # no status change, no history

    assert put(client, admin, order["id"], tracking_number="<b>x</b>").status_code == 422
    assert put(client, admin, order["id"], estimated_delivery="2020-01-01").status_code == 400
    assert put(client, admin, order["id"], tracking_number=None).json()["tracking_number"] is None

    put(client, admin, order["id"], status="confirmed", description="Seller accepted")
    assert track(client, customer, order["id"])["history"][0]["description"] == "Seller accepted"


def test_cancelled_order(client, admin, customer, order, ids):
    put(client, admin, order["id"], status="confirmed")
    put(client, admin, order["id"], status="cancelled")
    data = track(client, customer, order["id"])
    assert [(s["status"], s["state"]) for s in data["timeline"]] == [
        ("pending", "done"), ("confirmed", "done"), ("cancelled", "cancelled"),
    ]
    assert client.get(f"/api/products/{ids['Wheat Seeds']}").json()["stock"] == 10
    assert put(client, admin, order["id"], tracking_number="TRK123").status_code == 409


def test_permissions(client, admin, customer, make_customer, order):
    url = f"/api/orders/{order['id']}/tracking"
    other = make_customer("other@example.com")
    assert client.get(url).status_code == 401
    assert client.get(url, headers=other).status_code == 404
    assert client.get(url, headers=admin).status_code == 200
    assert client.get("/api/orders/my-orders").status_code == 401
    assert client.get("/api/orders/my-orders", headers=other).json() == []
    assert client.put(f"/api/admin/orders/{order['id']}/status", json={"status": "confirmed"}).status_code == 401
    assert put(client, customer, order["id"], status="confirmed").status_code == 403


def test_orders_from_before_tracking(client, customer, order):
    with engine.begin() as connection:
        connection.execute(text("DELETE FROM order_status_history"))
        connection.execute(text("UPDATE orders SET status = 'shipped', estimated_delivery = NULL"))
    init_db_module.init_db()
    init_db_module.init_db()  # running again adds nothing
    data = track(client, customer, order["id"])
    assert [h["status"] for h in data["history"]] == ["pending"]
    assert [s["state"] for s in data["timeline"]] == ["done", "done", "done", "current", "upcoming", "upcoming"]
    assert data["timeline"][1]["updated_at"] is None  # unknown, so not invented
