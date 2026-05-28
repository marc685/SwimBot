from __future__ import annotations
import io
import re
from datetime import date, datetime
from typing import Optional
import pandas as pd
from sqlalchemy.orm import Session
from database import Expense
from categoriser import categorise


DATE_FORMATS = [
    "%d/%m/%Y", "%Y-%m-%d", "%d-%m-%Y", "%m/%d/%Y",
    "%d %b %Y", "%d %B %Y", "%Y/%m/%d",
]


def parse_date(val: str) -> Optional[date]:
    val = str(val).strip()
    for fmt in DATE_FORMATS:
        try:
            return datetime.strptime(val, fmt).date()
        except ValueError:
            continue
    return None


def parse_amount(val) -> Optional[float]:
    if pd.isna(val):
        return None
    s = str(val).replace(" ", "").replace(",", "").replace("R", "").replace("ZAR", "")
    # Handle parentheses as negative
    if s.startswith("(") and s.endswith(")"):
        s = "-" + s[1:-1]
    try:
        return float(s)
    except ValueError:
        return None


def detect_columns(df: pd.DataFrame) -> dict:
    """Try to auto-detect date, description, and amount columns."""
    cols = [c.lower().strip() for c in df.columns]
    original = list(df.columns)

    def find_col(keywords):
        for kw in keywords:
            for i, c in enumerate(cols):
                if kw in c:
                    return original[i]
        return None

    date_col = find_col(["date", "transaction date", "trans date", "value date", "posting"])
    desc_col = find_col(["description", "narrative", "details", "merchant", "payee", "reference", "desc"])
    amount_col = find_col(["amount", "debit", "credit", "value", "rand", "zar"])

    # If amount not found, try debit/credit split
    debit_col = find_col(["debit"])
    credit_col = find_col(["credit"])

    return {
        "date": date_col,
        "description": desc_col,
        "amount": amount_col,
        "debit": debit_col,
        "credit": credit_col,
    }


def load_file(content: bytes, filename: str) -> pd.DataFrame:
    if filename.endswith(".xlsx") or filename.endswith(".xls"):
        return pd.read_excel(io.BytesIO(content))
    else:
        # Try multiple encodings
        for enc in ["utf-8", "latin-1", "cp1252"]:
            try:
                return pd.read_csv(io.BytesIO(content), encoding=enc)
            except Exception:
                continue
        raise ValueError("Could not parse CSV file")


def import_transactions(
    content: bytes,
    filename: str,
    column_mapping: dict,
    db: Session,
    source_file: str = None,
) -> dict:
    df = load_file(content, filename)

    date_col = column_mapping.get("date")
    desc_col = column_mapping.get("description")
    amount_col = column_mapping.get("amount")
    debit_col = column_mapping.get("debit")
    credit_col = column_mapping.get("credit")

    imported = 0
    skipped = 0
    needs_review = []

    for _, row in df.iterrows():
        raw_date = parse_date(row.get(date_col, "")) if date_col else None
        if not raw_date:
            continue

        description = str(row.get(desc_col, "")).strip() if desc_col else ""
        if not description:
            continue

        # Determine amount
        if amount_col:
            amount = parse_amount(row.get(amount_col))
        elif debit_col and credit_col:
            debit = parse_amount(row.get(debit_col)) or 0
            credit = parse_amount(row.get(credit_col)) or 0
            amount = credit - debit  # positive = income, negative = expense
        else:
            continue

        if amount is None:
            continue

        is_income = amount > 0
        abs_amount = abs(amount)

        # Deduplication check
        existing = db.query(Expense).filter(
            Expense.date == raw_date,
            Expense.description == description,
            Expense.amount == abs_amount,
        ).first()

        if existing:
            skipped += 1
            continue

        category, confidence = categorise(description, db)
        needs_manual = confidence < 0.8 or category in ("Uncategorised", "Other")

        expense = Expense(
            date=raw_date,
            description=description,
            amount=abs_amount,
            category=category,
            is_income=is_income,
            source_file=source_file or filename,
        )
        db.add(expense)
        db.flush()

        imported += 1
        if needs_manual:
            needs_review.append({
                "id": expense.id,
                "date": raw_date.isoformat(),
                "description": description,
                "amount": abs_amount,
                "category": category,
                "is_income": is_income,
            })

    db.commit()

    return {
        "imported": imported,
        "skipped": skipped,
        "needs_review": needs_review,
        "needs_review_count": len(needs_review),
    }


def preview_file(content: bytes, filename: str) -> dict:
    df = load_file(content, filename)
    mapping = detect_columns(df)
    preview_rows = df.head(5).fillna("").to_dict("records")
    return {
        "columns": list(df.columns),
        "detected_mapping": mapping,
        "preview": preview_rows,
        "total_rows": len(df),
    }
