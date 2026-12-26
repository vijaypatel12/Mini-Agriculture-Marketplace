"""Copy the whole database into one Excel file, one sheet per table.

Run from the backend folder:

    python export_excel.py

The file is written to backend/exports/ and its path is printed.
Passwords are never exported.
"""

import sys
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from enum import Enum
from pathlib import Path

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter
from sqlalchemy import select

from app import models  # noqa: F401  (registers the tables)
from app.database import Base, engine
from app.init_db import init_db

EXPORT_DIR = Path(__file__).resolve().parent / "exports"
HIDDEN_COLUMNS = {"password_hash"}
IST = timezone(timedelta(hours=5, minutes=30))

# Sheets in a helpful order; any table not listed here follows alphabetically.
SHEET_ORDER = ["users", "products", "categories", "sellers", "orders", "order_items", "addresses", "offers"]


def excel_value(value):
    """Turn a database value into something Excel can show."""
    if value is None:
        return None
    if isinstance(value, Enum):
        return value.value
    if isinstance(value, Decimal):
        return float(value)  # money is already in rupees here
    if isinstance(value, datetime):
        # Excel has no time zones: show Indian time.
        return value.astimezone(IST).replace(tzinfo=None) if value.tzinfo else value
    if isinstance(value, (bool, int, float, str, date)):
        return value
    return str(value)  # JSON columns and anything unusual


def export(path: Path) -> dict[str, int]:
    workbook = Workbook()
    workbook.remove(workbook.active)
    counts = {}

    names = sorted(Base.metadata.tables, key=lambda n: (SHEET_ORDER.index(n) if n in SHEET_ORDER else len(SHEET_ORDER), n))
    with engine.connect() as connection:
        for name in names:
            table = Base.metadata.tables[name]
            columns = [column for column in table.columns if column.name not in HIDDEN_COLUMNS]
            rows = connection.execute(select(*columns).order_by(*table.primary_key.columns)).all()

            sheet = workbook.create_sheet(title=name[:31])  # Excel's limit for sheet names
            sheet.append([column.name for column in columns])
            for row in rows:
                sheet.append([excel_value(value) for value in row])

            # Header styling, frozen header row, filter buttons and readable widths.
            for cell in sheet[1]:
                cell.font = Font(bold=True, color="FFFFFF")
                cell.fill = PatternFill("solid", start_color="047857")
                cell.alignment = Alignment(vertical="center")
            sheet.freeze_panes = "A2"
            sheet.auto_filter.ref = sheet.dimensions
            for index, column in enumerate(columns, start=1):
                longest = max([len(column.name), *(len(str(row[index - 1])) for row in rows if row[index - 1] is not None)])
                sheet.column_dimensions[get_column_letter(index)].width = min(max(longest + 2, 10), 50)
            for row in sheet.iter_rows(min_row=2):
                for cell in row:
                    if isinstance(cell.value, datetime):
                        cell.number_format = "dd-mmm-yyyy hh:mm"
            counts[name] = len(rows)

    path.parent.mkdir(exist_ok=True)
    workbook.save(path)
    return counts


if __name__ == "__main__":
    init_db()  # makes sure every table and column exists, without changing any data
    target = EXPORT_DIR / f"agrimarket-{datetime.now():%Y%m%d-%H%M%S}.xlsx"
    try:
        totals = export(target)
    except PermissionError:
        sys.exit(f"Could not write {target}. Close the file in Excel and run again.")
    print(f"Database: {engine.url.database}")
    for table_name, count in totals.items():
        print(f"  {table_name:<22}{count:>5} rows")
    print(f"Excel file: {target}")
