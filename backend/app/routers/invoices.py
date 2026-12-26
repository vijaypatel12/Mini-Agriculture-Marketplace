"""Invoices. There is one per order, built on request from the saved order, so
no invoice endpoint accepts prices or any other figures from the client."""

from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import func, or_, select

from app.models import Order, OrderStatus, Role, User
from app.schemas import Amount, Id, ORMModel
from app.security import CurrentUser, DbSession, require_admin
from app.services.invoice import build_invoice, order_id_from_invoice_number, render_invoice_pdf

router = APIRouter(prefix="/api", tags=["Invoices"])


class InvoiceLineOut(ORMModel):
    product_name: str
    seller_name: str
    quantity: int
    unit_price: Amount  # list price when ordered, before any offer
    line_total: Amount
    discount: Amount
    offer_title: str | None


class InvoiceSummary(ORMModel):
    invoice_number: str
    order_id: int
    invoice_date: datetime
    customer_name: str
    customer_email: str
    status: OrderStatus
    subtotal: Amount  # at list prices, before discounts
    discount: Amount
    taxable_value: Amount  # subtotal - discount
    gst_amount: Amount
    total: Amount


class InvoiceDetail(InvoiceSummary):
    customer_phone: str | None
    shipping_address: str
    gst_rate: Amount
    items: list[InvoiceLineOut]


class InvoicePage(ORMModel):
    items: list[InvoiceSummary]
    total: int


@router.get(
    "/orders/{order_id}/invoice",
    response_class=Response,
    responses={200: {"content": {"application/pdf": {}}, "description": "The invoice as an A4 PDF"}},
)
def download_invoice(order_id: Id, user: CurrentUser, db: DbSession):
    """Download the invoice for an order. Customers can fetch only their own
    orders' invoices; admins can fetch any."""
    order = db.get(Order, order_id)
    # Someone else's order looks the same as a missing one.
    if order is None or (order.user_id != user.id and user.role != Role.ADMIN):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Order not found")
    invoice = build_invoice(order)
    return Response(
        render_invoice_pdf(invoice),
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="{invoice.invoice_number}.pdf"',
            "Cache-Control": "private, no-store",
        },
    )


@router.get("/admin/invoices", response_model=InvoicePage, dependencies=[Depends(require_admin)])
def list_invoices(
    db: DbSession,
    order_id: Annotated[Id | None, Query(description="Exact order ID")] = None,
    search: Annotated[str | None, Query(max_length=100, description="Invoice number, customer name or email")] = None,
    skip: Annotated[int, Query(ge=0, le=1_000_000)] = 0,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
):
    """Admin: every invoice, newest first."""
    query = select(Order)
    if order_id is not None:
        query = query.where(Order.id == order_id)
    if search and search.strip():
        term = search.strip()
        numbered = order_id_from_invoice_number(term)
        if numbered is not None:
            query = query.where(Order.id == numbered)
        else:
            query = query.join(User, Order.user_id == User.id).where(
                or_(User.name.icontains(term, autoescape=True), User.email.icontains(term, autoescape=True))
            )
    total = db.scalar(select(func.count()).select_from(query.subquery()))
    orders = db.scalars(query.order_by(Order.id.desc()).offset(skip).limit(limit)).unique()
    return {"items": [build_invoice(order) for order in orders], "total": total}


@router.get("/admin/invoices/{order_id}", response_model=InvoiceDetail, dependencies=[Depends(require_admin)])
def get_invoice(order_id: Id, db: DbSession):
    """Admin: one invoice with its lines, as JSON."""
    order = db.get(Order, order_id)
    if order is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Order not found")
    return build_invoice(order)
