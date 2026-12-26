from datetime import datetime, timedelta, timezone
from decimal import Decimal
from io import BytesIO

from pypdf import PdfReader

from app.services.invoice import format_inr, order_id_from_invoice_number

ADDRESS = {"shipping_address": "12 Village Road\nBhopal 462001"}


def add(client, headers, product_id, quantity):
    return client.post("/api/cart/items", json={"product_id": product_id, "quantity": quantity}, headers=headers)


def place_spec_order(client, headers, ids):
    """Wheat Seeds x 2 + Urea Fertilizer x 1 = 1,300 + 234 GST = 1,534."""
    add(client, headers, ids["Wheat Seeds"], 2)
    add(client, headers, ids["Urea Fertilizer"], 1)
    response = client.post("/api/orders", json=ADDRESS, headers=headers)
    assert response.status_code == 201, response.text
    return response.json()


def pdf_text(response) -> str:
    assert response.status_code == 200, response.text
    assert response.headers["content-type"] == "application/pdf"
    assert response.content.startswith(b"%PDF")
    reader = PdfReader(BytesIO(response.content))
    # Long names wrap inside table cells, so compare with line breaks flattened.
    return " ".join(" ".join(page.extract_text() for page in reader.pages).split())


def test_format_inr_uses_indian_grouping():
    assert format_inr(Decimal("1534")) == "₹1,534.00"
    assert format_inr(Decimal("1234567.5")) == "₹12,34,567.50"
    assert format_inr(Decimal("99.5"), "Rs. ") == "Rs. 99.50"
    assert format_inr(Decimal("-50")) == "-₹50.00"


def test_invoice_number_parsing():
    assert order_id_from_invoice_number("INV-2026-000042") == 42
    assert order_id_from_invoice_number(" inv-2026-7 ") == 7
    assert order_id_from_invoice_number("42") is None
    assert order_id_from_invoice_number("INV-2026-") is None


def test_invoice_pdf_matches_the_spec_example(client, customer, ids):
    order = place_spec_order(client, customer, ids)
    response = client.get(f"/api/orders/{order['id']}/invoice", headers=customer)
    text = pdf_text(response)

    number = f"INV-{order['created_at'][:4]}-{order['id']:06d}"
    assert response.headers["content-disposition"] == f'attachment; filename="{number}.pdf"'
    reader = PdfReader(BytesIO(response.content))
    assert len(reader.pages) == 1
    assert [round(float(v)) for v in reader.pages[0].mediabox[2:]] == [595, 842]  # A4 in points

    for expected in (
        "Bharat Agrolink", "INVOICE", number, f"#{order['id']}",
        "Farmer", "farmer@example.com", "Phone: Not provided", "12 Village Road", "Bhopal 462001",
        "Product Name", "Seller Name", "Quantity", "Unit Price", "Item Total",
        "Wheat Seeds", "Seller A", "Urea Fertilizer", "Seller B",
        "500.00", "1,000.00", "300.00",
        "Subtotal", "1,300.00", "GST 18%", "234.00", "Final Payable Amount", "1,534.00",
    ):
        assert expected in text, f"{expected!r} missing from invoice:\n{text}"
    assert "Discount" not in text  # only printed when there is one


def test_invoice_shows_the_customers_phone(client, ids):
    body = {"name": "Asha Devi", "email": "asha@example.com", "password": "password123", "phone": "+91 98765 43210"}
    created = client.post("/api/auth/register", json=body)
    assert created.status_code == 201 and created.json()["phone"] == "+91 98765 43210"
    token = client.post("/api/auth/login", data={"username": body["email"], "password": body["password"]}).json()
    headers = {"Authorization": f"Bearer {token['access_token']}"}
    assert client.get("/api/auth/me", headers=headers).json()["phone"] == "+91 98765 43210"

    order = place_spec_order(client, headers, ids)
    text = pdf_text(client.get(f"/api/orders/{order['id']}/invoice", headers=headers))
    assert "Asha Devi" in text and "Phone: +91 98765 43210" in text

    assert client.post("/api/auth/register", json={**body, "email": "x@example.com", "phone": "call me"}).status_code == 422


def test_only_the_owner_or_an_admin_can_download(client, admin, customer, make_customer, ids):
    order = place_spec_order(client, customer, ids)
    url = f"/api/orders/{order['id']}/invoice"
    other = make_customer("other@example.com")

    assert client.get(url).status_code == 401
    assert client.get(url, headers={"Authorization": "Bearer not-a-token"}).status_code == 401
    assert client.get(url, headers=other).status_code == 404  # looks the same as a missing order
    assert client.get("/api/orders/9999/invoice", headers=customer).status_code == 404
    assert client.get("/api/orders/0/invoice", headers=customer).status_code == 422
    assert client.get(url, headers=customer).status_code == 200
    assert "1,534.00" in pdf_text(client.get(url, headers=admin))


def test_invoice_keeps_the_prices_charged_at_order_time(client, admin, customer, ids):
    order = place_spec_order(client, customer, ids)
    wheat = f"/api/products/{ids['Wheat Seeds']}"
    urea = client.get(f"/api/products/{ids['Urea Fertilizer']}").json()

    # Change everything that could leak into an old invoice.
    assert client.patch(wheat, json={"price": 9999, "name": "Renamed Wheat"}, headers=admin).status_code == 200
    assert client.patch(f"/api/sellers/{urea['seller']['id']}", json={"name": "Seller B Ltd"}, headers=admin).status_code == 200
    assert client.delete(f"/api/products/{urea['id']}", headers=admin).status_code == 204

    # Query parameters and bodies are ignored: no figure comes from the request.
    response = client.get(f"/api/orders/{order['id']}/invoice", params={"total": 1, "unit_price": 1}, headers=customer)
    text = pdf_text(response)
    for expected in ("Wheat Seeds", "Urea Fertilizer", "Seller B", "1,000.00", "300.00", "1,300.00", "234.00", "1,534.00"):
        assert expected in text
    for unexpected in ("Renamed Wheat", "9,999", "Seller B Ltd"):
        assert unexpected not in text


def test_invoice_numbers_are_unique_and_stable(client, customer, make_customer, ids):
    first = place_spec_order(client, customer, ids)
    add(client, customer, ids["Wheat Seeds"], 1)
    second = client.post("/api/orders", json=ADDRESS, headers=customer).json()
    other = make_customer("other@example.com")
    add(client, other, ids["Wheat Seeds"], 1)
    third = client.post("/api/orders", json=ADDRESS, headers=other).json()

    def number(order, headers):
        disposition = client.get(f"/api/orders/{order['id']}/invoice", headers=headers).headers["content-disposition"]
        return disposition.split('"')[1].removesuffix(".pdf")

    numbers = [number(first, customer), number(second, customer), number(third, other)]
    assert len(set(numbers)) == 3
    assert number(first, customer) == numbers[0]  # downloading again gives the same number


def test_cancelled_order_invoice_says_so(client, admin, customer, ids):
    order = place_spec_order(client, customer, ids)
    client.patch(f"/api/orders/{order['id']}/status", json={"status": "cancelled"}, headers=admin)
    text = pdf_text(client.get(f"/api/orders/{order['id']}/invoice", headers=customer))
    assert "Cancelled" in text and "This order was cancelled" in text


def test_long_orders_run_onto_more_pages(client, admin, customer, ids):
    seeded = client.get(f"/api/products/{ids['Wheat Seeds']}").json()
    for index in range(60):
        body = {
            "name": f"Hybrid Seed Variety {index:02d} <b>&amp;",  # markup in names must print as text
            "price": 10,
            "stock": 5,
            "category_id": seeded["category"]["id"],
            "seller_id": seeded["seller"]["id"],
        }
        product = client.post("/api/products", json=body, headers=admin)
        assert product.status_code == 201, product.text
        add(client, customer, product.json()["id"], 1)
    order = client.post("/api/orders", json=ADDRESS, headers=customer).json()

    response = client.get(f"/api/orders/{order['id']}/invoice", headers=customer)
    text = pdf_text(response)
    assert len(PdfReader(BytesIO(response.content)).pages) >= 2
    assert "Hybrid Seed Variety 59 <b>&amp;" in text
    assert "600.00" in text and "108.00" in text and "708.00" in text
    assert text.count("Product Name") >= 2  # table header repeats on each page


def test_admin_invoice_list_search_and_details(client, admin, customer, make_customer, ids):
    first = place_spec_order(client, customer, ids)
    other = make_customer("other@example.com")
    add(client, other, ids["Wheat Seeds"], 1)
    second = client.post("/api/orders", json=ADDRESS, headers=other).json()

    # Admin only.
    assert client.get("/api/admin/invoices").status_code == 401
    assert client.get("/api/admin/invoices", headers=customer).status_code == 403
    assert client.get(f"/api/admin/invoices/{first['id']}", headers=customer).status_code == 403

    page = client.get("/api/admin/invoices", headers=admin).json()
    assert page["total"] == 2
    assert [item["order_id"] for item in page["items"]] == [second["id"], first["id"]]  # newest first

    found = client.get("/api/admin/invoices", params={"order_id": first["id"]}, headers=admin).json()
    assert found["total"] == 1
    summary = found["items"][0]
    assert summary["invoice_number"].endswith(f"-{first['id']:06d}")
    figures = ("subtotal", "discount", "taxable_value", "gst_amount", "total")
    assert tuple(summary[key] for key in figures) == (1300, 0, 1300, 234, 1534)
    assert (summary["customer_name"], summary["customer_email"], summary["status"]) == ("Farmer", "farmer@example.com", "pending")

    assert client.get("/api/admin/invoices", params={"order_id": 9999}, headers=admin).json() == {"items": [], "total": 0}
    assert client.get("/api/admin/invoices", params={"order_id": "abc"}, headers=admin).status_code == 422
    by_number = client.get("/api/admin/invoices", params={"search": summary["invoice_number"]}, headers=admin).json()
    assert [item["order_id"] for item in by_number["items"]] == [first["id"]]
    by_email = client.get("/api/admin/invoices", params={"search": "OTHER@"}, headers=admin).json()
    assert [item["order_id"] for item in by_email["items"]] == [second["id"]]
    assert client.get("/api/admin/invoices", params={"limit": 1, "skip": 1}, headers=admin).json()["items"][0]["order_id"] == first["id"]

    detail = client.get(f"/api/admin/invoices/{first['id']}", headers=admin).json()
    assert detail["invoice_number"] == summary["invoice_number"]
    assert detail["gst_rate"] == 18 and detail["customer_phone"] is None
    assert detail["shipping_address"] == ADDRESS["shipping_address"]
    assert detail["items"] == [
        {"product_name": "Wheat Seeds", "seller_name": "Seller A", "quantity": 2, "unit_price": 500, "line_total": 1000,
         "discount": 0, "offer_title": None},
        {"product_name": "Urea Fertilizer", "seller_name": "Seller B", "quantity": 1, "unit_price": 300, "line_total": 300,
         "discount": 0, "offer_title": None},
    ]
    assert client.get("/api/admin/invoices/9999", headers=admin).status_code == 404


def test_invoice_shows_offer_discounts(client, admin, customer, ids):
    offer = {
        "title": "Season sale",
        "description": "Limited time",
        "discount_type": "percentage",
        "discount_value": 10,
        "start_date": (datetime.now(timezone.utc) - timedelta(hours=1)).isoformat(),
        "end_date": (datetime.now(timezone.utc) + timedelta(hours=24)).isoformat(),
    }
    assert client.post("/api/admin/offers", json=offer, headers=admin).status_code == 201
    order = place_spec_order(client, customer, ids)
    # 10% off everything: 1,300 at list price, 130 off, GST on 1,170 = 210.60.
    assert (order["discount"], order["subtotal"], order["gst_amount"], order["total"]) == (130, 1170, 210.6, 1380.6)

    text = pdf_text(client.get(f"/api/orders/{order['id']}/invoice", headers=customer))
    for expected in (
        "Offer: Season sale", "1,000.00", "300.00",
        "Subtotal ₹1,300.00", "Discount -₹130.00", "Taxable value ₹1,170.00", "GST 18% ₹210.60",
        "Final Payable Amount ₹1,380.60",
    ):
        assert expected in text, f"{expected!r} missing from invoice:\n{text}"

    detail = client.get(f"/api/admin/invoices/{order['id']}", headers=admin).json()
    figures = ("subtotal", "discount", "taxable_value", "gst_amount", "total")
    assert tuple(detail[key] for key in figures) == (1300, 130, 1170, 210.6, 1380.6)
    assert detail["items"][0] | {"seller_name": ""} == {
        "product_name": "Wheat Seeds", "seller_name": "", "quantity": 2, "unit_price": 500, "line_total": 1000,
        "discount": 100, "offer_title": "Season sale",
    }


def test_invoice_uses_the_phone_from_the_delivery_address(client, customer, ids):
    address = {
        "full_name": "Ravi Kumar", "phone": "9876543210", "house_number": "12", "street": "Village Road",
        "city": "Bhopal", "state": "Madhya Pradesh", "pincode": "462001",
    }
    saved = client.post("/api/addresses", json=address, headers=customer)
    assert saved.status_code == 201, saved.text
    add(client, customer, ids["Wheat Seeds"], 1)
    order = client.post("/api/orders", json={"address_id": saved.json()["id"]}, headers=customer).json()
    text = pdf_text(client.get(f"/api/orders/{order['id']}/invoice", headers=customer))
    assert "Phone: 9876543210" in text and "Ravi Kumar" in text and "462001" in text
