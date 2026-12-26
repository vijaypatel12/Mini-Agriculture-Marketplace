from datetime import datetime, timedelta, timezone

from app.database import SessionLocal
from app.models import Offer

ADDRESS = {"shipping_address": "Village Road, Bhopal"}


def iso(hours):
    return (datetime.now(timezone.utc) + timedelta(hours=hours)).isoformat()


def offer_body(**changes):
    body = {
        "title": "Season sale",
        "description": "Limited time",
        "discount_type": "percentage",
        "discount_value": 10,
        "start_date": iso(-1),
        "end_date": iso(24),
    }
    return body | changes


def create(client, admin, **changes):
    response = client.post("/api/admin/offers", json=offer_body(**changes), headers=admin)
    assert response.status_code == 201, response.text
    return response.json()


def products(client, **params):
    return {p["name"]: p for p in client.get("/api/products", params=params).json()["items"]}


def category_id(client, name):
    return next(c["id"] for c in client.get("/api/categories").json() if c["name"] == name)


def add(client, headers, product_id, quantity):
    return client.post("/api/cart/items", json={"product_id": product_id, "quantity": quantity}, headers=headers)


def end_now(offer_id):
    """Make an offer expire, as if its end date had just passed."""
    with SessionLocal() as db:
        db.get(Offer, offer_id).end_date = datetime.now(timezone.utc) - timedelta(seconds=1)
        db.commit()


# --- Managing offers ---
def test_permissions(client, customer):
    for method, url in [
        ("GET", "/api/offers"),
        ("POST", "/api/admin/offers"),
        ("PUT", "/api/admin/offers/1"),
        ("DELETE", "/api/admin/offers/1"),
    ]:
        assert client.request(method, url).status_code == 401, url
        assert client.request(method, url, headers=customer).status_code == 403, url
    assert client.get("/api/offers/active").json() == []


def test_create_update_delete(client, admin, ids):
    seeds = category_id(client, "Seeds")
    offer = create(client, admin, category_id=seeds, minimum_order_amount=200, maximum_discount=40)
    assert offer["status"] == "active" and offer["category"] == {"id": seeds, "name": "Seeds"}
    assert offer["product"] is None and offer["minimum_order_amount"] == 200 and offer["maximum_discount"] == 40

    url = f"/api/admin/offers/{offer['id']}"
    changed = offer_body(title="Wheat deal", discount_type="fixed", discount_value=50, product_id=ids["Wheat Seeds"])
    updated = client.put(url, json=changed, headers=admin).json()
    assert updated["title"] == "Wheat deal" and updated["product"]["name"] == "Wheat Seeds"
    assert updated["category"] is None and updated["maximum_discount"] is None
    assert [o["id"] for o in client.get("/api/offers", headers=admin).json()] == [offer["id"]]

    assert client.delete(url, headers=admin).status_code == 204
    assert client.delete(url, headers=admin).status_code == 404
    assert client.put(url, json=changed, headers=admin).status_code == 404


def test_invalid_offers_are_rejected(client, admin, ids):
    wheat = ids["Wheat Seeds"]
    bad = [
        {"discount_value": 0},
        {"discount_value": -5},
        {"discount_value": 100},
        {"discount_value": 150},
        {"discount_value": 10.555},
        {"discount_type": "bogus"},
        {"discount_type": "fixed", "discount_value": 50, "maximum_discount": 10},
        {"maximum_discount": 0},
        {"minimum_order_amount": -1},
        {"title": " "},
        {"end_date": iso(-2)},  # before the start date
        {"start_date": iso(-48), "end_date": iso(-24)},  # already over
        {"start_date": "2026-01-01T00:00:00"},  # no time zone
        {"end_date": "9999-12-31T23:59:59-12:00"},
        {"product_id": wheat, "category_id": 1},
        {"product_id": wheat, "discount_type": "fixed", "discount_value": 500},  # the whole price
    ]
    for change in bad:
        response = client.post("/api/admin/offers", json=offer_body(**change), headers=admin)
        assert response.status_code == 422, (change, response.text)
    for change in ({"product_id": 999}, {"category_id": 999}):
        assert client.post("/api/admin/offers", json=offer_body(**change), headers=admin).status_code == 404
    assert client.get("/api/offers", headers=admin).json() == []


def test_dates_keep_their_instant_across_time_zones(client, admin):
    offer = create(client, admin, start_date="2026-01-01T18:00:00+05:30", end_date="2099-01-01T00:00:00+05:30")
    assert offer["start_date"] == "2026-01-01T12:30:00Z"
    assert offer["end_date"] == "2098-12-31T18:30:00Z"


def test_only_running_offers_are_active(client, admin, ids):
    running = create(client, admin, title="Running")
    create(client, admin, title="Scheduled", start_date=iso(1), discount_value=50)
    create(client, admin, title="Switched off", is_active=False, discount_value=60)
    expired = create(client, admin, title="Expired", discount_value=70)
    end_now(expired["id"])

    assert [o["title"] for o in client.get("/api/offers/active").json()] == ["Running"]
    statuses = {o["title"]: o["status"] for o in client.get("/api/offers", headers=admin).json()}
    assert statuses == {
        "Running": "active", "Scheduled": "scheduled", "Switched off": "inactive", "Expired": "expired"
    }
    # Only the running 10% counts, although the others are larger.
    assert products(client)["Wheat Seeds"]["offer"]["id"] == running["id"]

    # An expired offer can still be switched off, but not saved with a new past date.
    url = f"/api/admin/offers/{expired['id']}"
    current = next(o for o in client.get("/api/offers", headers=admin).json() if o["id"] == expired["id"])
    keep = {k: current[k] for k in offer_body()} | {"is_active": False}
    assert client.put(url, json=keep, headers=admin).json()["status"] == "inactive"
    assert client.put(url, json=keep | {"end_date": iso(-0.5)}, headers=admin).status_code == 422
    assert client.put(url, json=keep | {"end_date": iso(5), "is_active": True}, headers=admin).json()["status"] == "active"


# --- Prices ---
def test_product_prices_show_the_best_offer(client, admin, ids):
    assert products(client)["Wheat Seeds"]["offer"] is None

    seeds = category_id(client, "Seeds")
    create(client, admin, category_id=seeds)  # 10% off seeds
    listed = products(client)
    offer = listed["Wheat Seeds"]["offer"]
    assert listed["Wheat Seeds"]["price"] == 500
    assert (offer["discounted_price"], offer["discount_amount"], offer["discount_percent"]) == (450, 50, 10)
    assert listed["Mustard Seeds"]["offer"]["discounted_price"] == 630
    assert listed["Urea Fertilizer"]["offer"] is None

    # A larger product offer wins; offers do not stack.
    best = create(client, admin, title="Wheat special", product_id=ids["Wheat Seeds"], discount_type="fixed", discount_value=120)
    offer = client.get(f"/api/products/{ids['Wheat Seeds']}").json()["offer"]
    assert (offer["id"], offer["discounted_price"], offer["discount_percent"]) == (best["id"], 380, 24)

    # A capped percentage: 50% of 500 would be 250, limited to 150.
    create(client, admin, title="Half price", discount_value=50, maximum_discount=150)
    listed = products(client)
    assert listed["Wheat Seeds"]["offer"]["discounted_price"] == 350
    assert listed["Urea Fertilizer"]["offer"]["discounted_price"] == 150  # 50% of 300, under the cap


def test_fixed_offer_never_makes_a_product_free(client, admin, ids):
    create(client, admin, discount_type="fixed", discount_value=300)  # store-wide
    listed = products(client)
    assert listed["Wheat Seeds"]["offer"]["discounted_price"] == 200
    assert listed["Urea Fertilizer"]["offer"] is None  # costs exactly 300


def test_filter_products_by_offer(client, admin, ids):
    assert products(client, on_offer=True) == {}
    seeds = create(client, admin, category_id=category_id(client, "Seeds"))
    urea = create(client, admin, product_id=ids["Urea Fertilizer"], discount_value=20)
    scheduled = create(client, admin, start_date=iso(1))

    assert set(products(client, on_offer=True)) == {"Wheat Seeds", "Mustard Seeds", "Urea Fertilizer"}
    assert set(products(client, offer_id=seeds["id"])) == {"Wheat Seeds", "Mustard Seeds"}
    assert set(products(client, offer_id=urea["id"])) == {"Urea Fertilizer"}
    assert set(products(client, on_offer=True, search="wheat")) == {"Wheat Seeds"}
    assert products(client, offer_id=scheduled["id"]) == {}
    assert products(client, offer_id=999) == {}
    assert client.get("/api/products", params={"on_offer": True, "limit": 1}).json()["total"] == 3


def test_cart_and_order_use_discounted_prices(client, admin, customer, ids):
    create(client, admin, title="Seed sale", category_id=category_id(client, "Seeds"))
    add(client, customer, ids["Wheat Seeds"], 2)
    cart = add(client, customer, ids["Urea Fertilizer"], 1).json()
    # Wheat 2 x 450 + Urea 300 = 1200; GST 216.
    assert (cart["discount"], cart["subtotal"], cart["gst_amount"], cart["total"]) == (100, 1200, 216, 1416)
    wheat, urea = cart["sellers"][0]["items"][0], cart["sellers"][1]["items"][0]
    assert (wheat["unit_price"], wheat["original_unit_price"], wheat["offer_title"]) == (450, 500, "Seed sale")
    assert wheat["line_total"] == 900 and cart["sellers"][0]["subtotal"] == 900
    assert (urea["unit_price"], urea["original_unit_price"], urea["offer_title"]) == (300, 300, None)

    # Amounts sent by the client are ignored.
    fake = ADDRESS | {"discount": 1199, "subtotal": 1, "total": 1, "unit_price": 1}
    response = client.post("/api/orders", json=fake, headers=customer)
    assert response.status_code == 201, response.text
    order = response.json()
    assert (order["discount"], order["subtotal"], order["gst_amount"], order["total"]) == (100, 1200, 216, 1416)

    # The order keeps its prices after the offer is gone.
    for offer in client.get("/api/offers", headers=admin).json():
        assert client.delete(f"/api/admin/offers/{offer['id']}", headers=admin).status_code == 204
    saved = client.get(f"/api/orders/{order['id']}", headers=customer).json()
    assert saved == order
    assert saved["sellers"][0]["items"][0]["offer_title"] == "Seed sale"


def test_expired_offer_is_not_charged_at_checkout(client, admin, customer, ids):
    offer = create(client, admin)
    assert add(client, customer, ids["Wheat Seeds"], 1).json()["total"] == 531  # 450 + 18%
    end_now(offer["id"])
    assert client.get("/api/cart", headers=customer).json()["discount"] == 0
    order = client.post("/api/orders", json=ADDRESS, headers=customer).json()
    assert (order["discount"], order["subtotal"], order["total"]) == (0, 500, 590)


def test_minimum_order_amount(client, admin, customer, ids):
    create(client, admin, minimum_order_amount=1000)
    # The product page shows the offer and its condition.
    offer = products(client)["Wheat Seeds"]["offer"]
    assert (offer["discounted_price"], offer["minimum_order_amount"]) == (450, 1000)

    cart = add(client, customer, ids["Wheat Seeds"], 1).json()  # 500: below the minimum
    assert (cart["discount"], cart["subtotal"]) == (0, 500)
    cart = add(client, customer, ids["Wheat Seeds"], 1).json()  # 1000 before discount: reached
    assert (cart["discount"], cart["subtotal"]) == (100, 900)


def test_deleting_a_product_removes_its_offers(client, admin, ids):
    create(client, admin, product_id=ids["Wheat Seeds"])
    assert client.delete(f"/api/products/{ids['Wheat Seeds']}", headers=admin).status_code == 204
    assert client.get("/api/offers", headers=admin).json() == []
