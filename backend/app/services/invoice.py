"""Invoices: the invoice number, the figures, and the A4 PDF.

Everything here is read from the saved order. Order items carry their own copy
of the product name, seller name and unit price, so an invoice never changes
when a product is edited or deleted later.
"""

import re
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from io import BytesIO
from pathlib import Path
from xml.sax.saxutils import escape

from reportlab.graphics.shapes import Drawing, Path as ShapePath, Rect
from reportlab.lib import colors
from reportlab.lib.enums import TA_RIGHT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from app.config import GST_RATE
from app.models import Order, OrderStatus

BUSINESS_NAME = "Bharat Agrolink"
BUSINESS_TAGLINE = "Agriculture Marketplace"

IST = timezone(timedelta(hours=5, minutes=30), "IST")  # invoices are dated in Indian time

GREEN = colors.HexColor("#047857")
DARK = colors.HexColor("#1c1917")
GREY = colors.HexColor("#57534e")
LINE = colors.HexColor("#d6d3d1")
TINT = colors.HexColor("#ecfdf5")

_NUMBER_PATTERN = re.compile(r"^INV-(\d{4})-(\d{1,18})$", re.IGNORECASE)


def invoice_date(order: Order) -> datetime:
    return order.created_at.astimezone(IST)


def invoice_number(order: Order) -> str:
    """INV-<year>-<order id>. One invoice per order, so the order id makes it unique."""
    return f"INV-{invoice_date(order).year}-{order.id:06d}"


def order_id_from_invoice_number(text: str) -> int | None:
    match = _NUMBER_PATTERN.match(text.strip())
    return int(match.group(2)) if match else None


@dataclass(frozen=True)
class InvoiceLine:
    product_name: str
    seller_name: str
    quantity: int
    unit_price: Decimal  # the list price when the order was placed, before any offer
    line_total: Decimal  # unit_price x quantity
    discount: Decimal  # taken off this line by an offer; zero when none applied
    offer_title: str | None


@dataclass(frozen=True)
class Invoice:
    invoice_number: str
    order_id: int
    invoice_date: datetime
    status: OrderStatus
    customer_name: str
    customer_email: str
    customer_phone: str | None
    shipping_address: str
    items: list[InvoiceLine]
    subtotal: Decimal  # at list prices, before discounts
    discount: Decimal
    taxable_value: Decimal  # subtotal - discount; GST is charged on this
    gst_rate: Decimal
    gst_amount: Decimal
    total: Decimal


def build_invoice(order: Order) -> Invoice:
    """Collect the invoice figures from the saved order. Nothing is recalculated
    from current product prices, and nothing comes from the request."""
    items = []
    for item in order.items:
        # `unit_price` on the order is the price paid. When an offer applied,
        # `original_price` is the list price it was taken off.
        list_price = item.original_price if item.original_price is not None else item.unit_price
        items.append(
            InvoiceLine(
                product_name=item.product_name,
                seller_name=item.seller_name,
                quantity=item.quantity,
                unit_price=list_price,
                line_total=list_price * item.quantity,
                discount=(list_price - item.unit_price) * item.quantity,
                offer_title=item.offer_title,
            )
        )
    discount = sum((line.discount for line in items), Decimal(0))
    # The phone number given with the delivery address at checkout, else the account's.
    phone = (order.shipping_details or {}).get("phone") or order.user.phone
    return Invoice(
        invoice_number=invoice_number(order),
        order_id=order.id,
        invoice_date=invoice_date(order),
        status=order.status,
        customer_name=order.user.name,
        customer_email=order.user.email,
        customer_phone=str(phone) if phone else None,
        shipping_address=order.shipping_address,
        items=items,
        subtotal=order.subtotal + discount,
        discount=discount,
        taxable_value=order.subtotal,
        gst_rate=GST_RATE,
        gst_amount=order.gst_amount,
        total=order.total,
    )


# --- Fonts -------------------------------------------------------------------
# PDF's built-in Helvetica has no rupee sign. Use a system font that has one;
# if none is installed, fall back to Helvetica and write "Rs." instead.
_FONT_CANDIDATES = [
    ("C:/Windows/Fonts/arial.ttf", "C:/Windows/Fonts/arialbd.ttf"),
    ("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"),
    ("/usr/share/fonts/dejavu/DejaVuSans.ttf", "/usr/share/fonts/dejavu/DejaVuSans-Bold.ttf"),
    ("/System/Library/Fonts/Supplemental/Arial.ttf", "/System/Library/Fonts/Supplemental/Arial Bold.ttf"),
    ("/Library/Fonts/Arial.ttf", "/Library/Fonts/Arial Bold.ttf"),
]
_fonts: tuple[str, str, str] | None = None  # (regular, bold, rupee prefix)


def _load_fonts() -> tuple[str, str, str]:
    global _fonts
    if _fonts is None:
        _fonts = ("Helvetica", "Helvetica-Bold", "Rs. ")
        for regular, bold in _FONT_CANDIDATES:
            if Path(regular).is_file() and Path(bold).is_file():
                try:
                    pdfmetrics.registerFont(TTFont("Invoice", regular))
                    pdfmetrics.registerFont(TTFont("Invoice-Bold", bold))
                except Exception:  # unreadable or unsupported font file: try the next one
                    continue
                _fonts = ("Invoice", "Invoice-Bold", "\u20b9")
                break
    return _fonts


def format_inr(amount: Decimal, prefix: str = "\u20b9") -> str:
    """Indian digit grouping with paise: 1234567.5 -> ₹12,34,567.50"""
    whole, paise = f"{abs(amount):.2f}".split(".")
    head, tail = whole[:-3], whole[-3:]
    groups = []
    while head:
        groups.insert(0, head[-2:])
        head = head[:-2]
    grouped = ",".join([*groups, tail])
    return f"{'-' if amount < 0 else ''}{prefix}{grouped}.{paise}"


# --- PDF ---------------------------------------------------------------------
def _logo(size: float = 15 * mm) -> Drawing:
    """The sprout mark, drawn as vectors so no image file is needed."""
    drawing = Drawing(size, size)
    drawing.add(Rect(0, 0, size, size, rx=size * 0.22, ry=size * 0.22, fillColor=GREEN, strokeColor=None))
    u = size / 32  # the mark is designed on a 32-unit grid, y pointing up

    def stroke(points):
        path = ShapePath(strokeColor=colors.white, strokeWidth=2.2 * u, fillColor=None, strokeLineCap=1, strokeLineJoin=1)
        path.moveTo(points[0][0] * u, points[0][1] * u)
        for control1, control2, end in points[1:]:
            path.curveTo(control1[0] * u, control1[1] * u, control2[0] * u, control2[1] * u, end[0] * u, end[1] * u)
        return path

    drawing.add(stroke([(16, 6), ((16, 10), (16, 14), (16, 18))]))  # stem
    drawing.add(stroke([(16, 18), ((16, 22), (19, 25), (24, 25)), ((24, 20), (21, 17), (16, 18))]))  # right leaf
    drawing.add(stroke([(16, 14), ((16, 17), (13.5, 20), (9, 20)), ((9, 15.5), (12, 13), (16, 14))]))  # left leaf
    return drawing


def render_invoice_pdf(invoice: Invoice) -> bytes:
    regular, bold, rupee = _load_fonts()

    def money(amount: Decimal) -> str:
        return format_inr(amount, rupee)

    def style(name, **options) -> ParagraphStyle:
        return ParagraphStyle(name, **{"fontName": regular, "fontSize": 9.5, "leading": 13, "textColor": DARK, **options})

    body = style("body")
    small = style("small", fontSize=8, leading=11, textColor=GREY)
    label = style("label", fontName=bold, fontSize=7.5, leading=10, textColor=GREY)
    right = style("right", alignment=TA_RIGHT)
    head = style("head", fontName=bold, fontSize=8.5, textColor=colors.white)
    head_right = style("head_right", fontName=bold, fontSize=8.5, textColor=colors.white, alignment=TA_RIGHT)

    def text(value: str, paragraph_style=body) -> Paragraph:
        # Customer-entered text is escaped so it can never be read as markup.
        return Paragraph(escape(value).replace("\n", "<br/>"), paragraph_style)

    buffer = BytesIO()
    document = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=18 * mm,
        rightMargin=18 * mm,
        topMargin=16 * mm,
        bottomMargin=20 * mm,
        title=f"Invoice {invoice.invoice_number}",
        author=BUSINESS_NAME,
        subject=f"Order #{invoice.order_id}",
    )
    width = document.width
    story = []

    # Header: logo and business name on the left, invoice title on the right.
    brand = Table(
        [[_logo(), [
            Paragraph(BUSINESS_NAME, style("brand", fontName=bold, fontSize=18, leading=21, textColor=GREEN)),
            Paragraph(BUSINESS_TAGLINE, small),
        ]]],
        colWidths=[19 * mm, width * 0.55 - 19 * mm],
        style=[("VALIGN", (0, 0), (-1, -1), "MIDDLE"), ("LEFTPADDING", (0, 0), (-1, -1), 0)],
    )
    title = [
        Paragraph("INVOICE", style("title", fontName=bold, fontSize=20, leading=23, alignment=TA_RIGHT)),
        Paragraph(escape(invoice.invoice_number), style("number", fontSize=10, textColor=GREY, alignment=TA_RIGHT)),
    ]
    story.append(
        Table(
            [[brand, title]],
            colWidths=[width * 0.55, width * 0.45],
            style=[
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("LEFTPADDING", (0, 0), (-1, -1), 0),
                ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 10),
                ("LINEBELOW", (0, 0), (-1, -1), 1.2, GREEN),
            ],
        )
    )
    story.append(Spacer(1, 7 * mm))

    # Invoice facts.
    facts = [
        ("INVOICE NUMBER", invoice.invoice_number),
        ("ORDER ID", f"#{invoice.order_id}"),
        ("INVOICE DATE", invoice.invoice_date.strftime("%d %b %Y")),
        ("ORDER STATUS", invoice.status.value.capitalize()),
    ]
    story.append(
        Table(
            [[Paragraph(name, label) for name, _ in facts], [text(value, style("fact", fontName=bold)) for _, value in facts]],
            colWidths=[width / 4] * 4,
            style=[
                ("BACKGROUND", (0, 0), (-1, -1), TINT),
                ("LEFTPADDING", (0, 0), (-1, -1), 8),
                ("TOPPADDING", (0, 0), (-1, 0), 7),
                ("BOTTOMPADDING", (0, 0), (-1, 0), 0),
                ("BOTTOMPADDING", (0, 1), (-1, 1), 7),
            ],
        )
    )
    story.append(Spacer(1, 6 * mm))

    # Customer and shipping address.
    billed_to = [
        Paragraph("BILLED TO", label),
        text(invoice.customer_name, style("customer", fontName=bold, fontSize=10.5, leading=15)),
        text(f"Email: {invoice.customer_email}"),
        text(f"Phone: {invoice.customer_phone or 'Not provided'}"),
    ]
    ship_to = [Paragraph("SHIPPING ADDRESS", label), Spacer(1, 2), text(invoice.shipping_address)]
    story.append(
        Table(
            [[billed_to, ship_to]],
            colWidths=[width / 2] * 2,
            style=[("VALIGN", (0, 0), (-1, -1), "TOP"), ("LEFTPADDING", (0, 0), (-1, -1), 0)],
        )
    )
    story.append(Spacer(1, 7 * mm))

    # Products.
    rows = [[
        Paragraph("#", head),
        Paragraph("Product Name", head),
        Paragraph("Seller Name", head),
        Paragraph("Quantity", head_right),
        Paragraph("Unit Price", head_right),
        Paragraph("Item Total", head_right),
    ]]
    for index, line in enumerate(invoice.items, start=1):
        product = [text(line.product_name)]
        if line.discount > 0:
            product.append(text(f"Offer: {line.offer_title or 'Discount'} (-{money(line.discount)})", small))
        rows.append([
            Paragraph(str(index), body),
            product,
            text(line.seller_name),
            Paragraph(str(line.quantity), right),
            Paragraph(money(line.unit_price), right),
            Paragraph(money(line.line_total), right),
        ])
    fixed = [9 * mm, 20 * mm, 28 * mm, 30 * mm]  # "#", quantity, unit price, item total
    flexible = width - sum(fixed)
    story.append(
        Table(
            rows,
            colWidths=[fixed[0], flexible * 0.58, flexible * 0.42, *fixed[1:]],
            repeatRows=1,  # the header row is repeated when the table runs onto another page
            style=[
                ("BACKGROUND", (0, 0), (-1, 0), GREEN),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("TOPPADDING", (0, 0), (-1, -1), 6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
                ("LINEBELOW", (0, 1), (-1, -1), 0.5, LINE),
            ],
        )
    )
    story.append(Spacer(1, 5 * mm))

    # Totals.
    totals = [[Paragraph("Subtotal", body), Paragraph(money(invoice.subtotal), right)]]
    if invoice.discount > 0:
        # GST is charged on the discounted amount, so the discount comes first.
        totals.append([Paragraph("Discount", body), Paragraph(money(-invoice.discount), right)])
        totals.append([Paragraph("Taxable value", body), Paragraph(money(invoice.taxable_value), right)])
    totals.append([Paragraph(f"GST {invoice.gst_rate.normalize():f}%", body), Paragraph(money(invoice.gst_amount), right)])
    totals.append([
        Paragraph("Final Payable Amount", style("payable", fontName=bold, fontSize=11, textColor=colors.white)),
        Paragraph(money(invoice.total), style("payable_right", fontName=bold, fontSize=11, textColor=colors.white, alignment=TA_RIGHT)),
    ])
    totals_table = Table(
        totals,
        colWidths=[46 * mm, 34 * mm],
        style=[
            ("LINEBELOW", (0, 0), (-1, -2), 0.5, LINE),
            ("BACKGROUND", (0, -1), (-1, -1), GREEN),
            ("TOPPADDING", (0, 0), (-1, -1), 6),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
        ],
    )

    # GST breakdown, beside the totals.
    tax_rows = [
        [Paragraph("GST BREAKDOWN", label), "", ""],
        [Paragraph("Taxable value", small), Paragraph("Rate", small), Paragraph("GST amount", style("small_right", fontSize=8, textColor=GREY, alignment=TA_RIGHT))],
        [Paragraph(money(invoice.taxable_value), body), Paragraph(f"{invoice.gst_rate.normalize():f}%", body), Paragraph(money(invoice.gst_amount), right)],
    ]
    tax_table = Table(
        tax_rows,
        colWidths=[32 * mm, 16 * mm, 30 * mm],
        style=[
            ("SPAN", (0, 0), (-1, 0)),
            ("LINEBELOW", (0, 1), (-1, 1), 0.5, LINE),
            ("LEFTPADDING", (0, 0), (0, -1), 0),
            ("TOPPADDING", (0, 0), (-1, -1), 3),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
        ],
    )
    notes = [tax_table, Spacer(1, 3 * mm), Paragraph("GST is charged on the taxable value and rounded to the nearest paisa.", small)]
    story.append(
        Table(
            [[notes, totals_table]],
            colWidths=[width - 80 * mm, 80 * mm],
            style=[
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 0),
                ("RIGHTPADDING", (0, 0), (-1, -1), 0),
            ],
        )
    )

    if invoice.status == OrderStatus.CANCELLED:
        story.append(Spacer(1, 6 * mm))
        story.append(Paragraph("This order was cancelled. No payment is due.", style("cancelled", fontName=bold, textColor=colors.HexColor("#b91c1c"))))

    def footer(canvas, doc):
        canvas.saveState()
        canvas.setStrokeColor(LINE)
        canvas.line(doc.leftMargin, 14 * mm, A4[0] - doc.rightMargin, 14 * mm)
        canvas.setFont(regular, 7.5)
        canvas.setFillColor(GREY)
        canvas.drawString(
            doc.leftMargin, 10 * mm, f"{BUSINESS_NAME} · Computer-generated invoice · Prices are those charged when the order was placed."
        )
        canvas.drawRightString(A4[0] - doc.rightMargin, 10 * mm, f"{invoice.invoice_number} · Page {doc.page}")
        canvas.restoreState()

    document.build(story, onFirstPage=footer, onLaterPages=footer)
    return buffer.getvalue()
