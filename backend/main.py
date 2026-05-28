from __future__ import annotations
import csv
import io
import os
from collections import defaultdict
from datetime import date, datetime, timedelta
from typing import Optional

from fastapi import Depends, FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from sqlalchemy.orm import Session

from database import (
    AppSettings, BalanceEntry, CategoryRule, Expense,
    MonthlyBudget, get_db, init_db,
)
from categoriser import categorise, learn_from_correction, seed_rules
from importer import import_transactions, preview_file
from seed_data import seed

app = FastAPI(title="Expense Analyser")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def startup():
    init_db()
    db = next(get_db())
    try:
        seed(db)
    finally:
        db.close()


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _month_range(year_month: str):
    """Return (first_day, last_day) for a 'YYYY-MM' string."""
    y, m = int(year_month[:4]), int(year_month[5:7])
    first = date(y, m, 1)
    if m == 12:
        last = date(y + 1, 1, 1) - timedelta(days=1)
    else:
        last = date(y, m + 1, 1) - timedelta(days=1)
    return first, last


def _current_month() -> str:
    today = date.today()
    return today.strftime("%Y-%m")


def _prev_months(year_month: str, n: int) -> list[str]:
    y, m = int(year_month[:4]), int(year_month[5:7])
    result = []
    for _ in range(n):
        m -= 1
        if m == 0:
            m = 12
            y -= 1
        result.append(f"{y:04d}-{m:02d}")
    return result


# ---------------------------------------------------------------------------
# Expenses
# ---------------------------------------------------------------------------

class ExpenseUpdate(BaseModel):
    category: Optional[str] = None
    subcategory: Optional[str] = None
    description: Optional[str] = None
    amount: Optional[float] = None
    date: Optional[str] = None
    is_income: Optional[bool] = None


@app.get("/api/expenses")
def list_expenses(
    month: Optional[str] = None,
    category: Optional[str] = None,
    is_income: Optional[bool] = None,
    page: int = 1,
    page_size: int = 50,
    db: Session = Depends(get_db),
):
    q = db.query(Expense)
    if month:
        first, last = _month_range(month)
        q = q.filter(Expense.date >= first, Expense.date <= last)
    if category:
        q = q.filter(Expense.category == category)
    if is_income is not None:
        q = q.filter(Expense.is_income == is_income)
    total = q.count()
    expenses = q.order_by(Expense.date.desc()).offset((page - 1) * page_size).limit(page_size).all()
    return {
        "total": total,
        "page": page,
        "page_size": page_size,
        "items": [_expense_dict(e) for e in expenses],
    }


@app.get("/api/expenses/{expense_id}")
def get_expense(expense_id: int, db: Session = Depends(get_db)):
    e = db.query(Expense).filter(Expense.id == expense_id).first()
    if not e:
        raise HTTPException(404, "Not found")
    return _expense_dict(e)


@app.put("/api/expenses/{expense_id}")
def update_expense(expense_id: int, body: ExpenseUpdate, db: Session = Depends(get_db)):
    e = db.query(Expense).filter(Expense.id == expense_id).first()
    if not e:
        raise HTTPException(404, "Not found")
    if body.category is not None:
        old_cat = e.category
        e.category = body.category
        if old_cat != body.category:
            learn_from_correction(e.description, body.category, db)
    if body.subcategory is not None:
        e.subcategory = body.subcategory
    if body.description is not None:
        e.description = body.description
    if body.amount is not None:
        e.amount = body.amount
    if body.date is not None:
        e.date = datetime.strptime(body.date, "%Y-%m-%d").date()
    if body.is_income is not None:
        e.is_income = body.is_income
    db.commit()
    return _expense_dict(e)


@app.delete("/api/expenses/{expense_id}")
def delete_expense(expense_id: int, db: Session = Depends(get_db)):
    e = db.query(Expense).filter(Expense.id == expense_id).first()
    if not e:
        raise HTTPException(404, "Not found")
    db.delete(e)
    db.commit()
    return {"ok": True}


@app.post("/api/expenses/bulk-categorise")
def bulk_categorise(body: dict, db: Session = Depends(get_db)):
    items = body.get("items", [])
    for item in items:
        e = db.query(Expense).filter(Expense.id == item["id"]).first()
        if e:
            e.category = item["category"]
            learn_from_correction(e.description, item["category"], db)
    db.commit()
    return {"updated": len(items)}


def _expense_dict(e: Expense) -> dict:
    return {
        "id": e.id,
        "date": e.date.isoformat() if e.date else None,
        "description": e.description,
        "amount": e.amount,
        "category": e.category,
        "subcategory": e.subcategory,
        "source_file": e.source_file,
        "is_income": e.is_income,
        "created_at": e.created_at.isoformat() if e.created_at else None,
    }


# ---------------------------------------------------------------------------
# Dashboard
# ---------------------------------------------------------------------------

@app.get("/api/dashboard/summary")
def dashboard_summary(month: Optional[str] = None, db: Session = Depends(get_db)):
    month = month or _current_month()
    first, last = _month_range(month)

    expenses = db.query(Expense).filter(
        Expense.date >= first, Expense.date <= last
    ).all()

    total_spent = sum(e.amount for e in expenses if not e.is_income)
    total_income = sum(e.amount for e in expenses if e.is_income)
    net = total_income - total_spent
    count = len([e for e in expenses if not e.is_income])

    return {
        "month": month,
        "total_spent": round(total_spent, 2),
        "total_income": round(total_income, 2),
        "net": round(net, 2),
        "transaction_count": count,
    }


@app.get("/api/dashboard/category-breakdown")
def category_breakdown(month: Optional[str] = None, db: Session = Depends(get_db)):
    month = month or _current_month()
    first, last = _month_range(month)

    # Current month
    current_expenses = db.query(Expense).filter(
        Expense.date >= first,
        Expense.date <= last,
        Expense.is_income == False,
    ).all()

    # Last month
    prev1 = _prev_months(month, 1)[0]
    p1_first, p1_last = _month_range(prev1)
    prev1_expenses = db.query(Expense).filter(
        Expense.date >= p1_first,
        Expense.date <= p1_last,
        Expense.is_income == False,
    ).all()

    # 3-month average (previous 3 months)
    prev3 = _prev_months(month, 3)
    prev3_totals: dict[str, list[float]] = defaultdict(list)
    for pm in prev3:
        pf, pl = _month_range(pm)
        pexp = db.query(Expense).filter(
            Expense.date >= pf, Expense.date <= pl, Expense.is_income == False
        ).all()
        by_cat: dict[str, float] = defaultdict(float)
        for e in pexp:
            by_cat[e.category] += e.amount
        for cat, amt in by_cat.items():
            prev3_totals[cat].append(amt)

    # Budgets
    budgets = {
        b.category: b.monthly_limit
        for b in db.query(MonthlyBudget).filter(MonthlyBudget.year_month.is_(None)).all()
    }

    current_by_cat: dict[str, float] = defaultdict(float)
    for e in current_expenses:
        current_by_cat[e.category] += e.amount

    prev1_by_cat: dict[str, float] = defaultdict(float)
    for e in prev1_expenses:
        prev1_by_cat[e.category] += e.amount

    all_cats = set(current_by_cat) | set(prev1_by_cat) | set(budgets)
    result = []
    for cat in sorted(all_cats):
        if cat in ("Income",):
            continue
        this_month = current_by_cat.get(cat, 0)
        last_month = prev1_by_cat.get(cat, 0)
        avg3 = (
            sum(prev3_totals.get(cat, [0])) / max(len(prev3_totals.get(cat, [1])), 1)
            if prev3_totals.get(cat) else 0
        )
        budget = budgets.get(cat)
        variance = this_month - avg3

        # Flags
        spike = avg3 > 0 and this_month > avg3 * 1.2
        over_budget = budget is not None and this_month > budget
        near_budget = (
            budget is not None
            and not over_budget
            and budget > 0
            and this_month >= budget * 0.8
        )

        result.append({
            "category": cat,
            "this_month": round(this_month, 2),
            "last_month": round(last_month, 2),
            "avg_3month": round(avg3, 2),
            "budget_limit": budget,
            "variance": round(variance, 2),
            "spike": spike,
            "over_budget": over_budget,
            "near_budget": near_budget,
        })

    result.sort(key=lambda x: x["this_month"], reverse=True)
    return result


@app.get("/api/dashboard/daily-spend")
def daily_spend(month: Optional[str] = None, db: Session = Depends(get_db)):
    month = month or _current_month()
    first, last = _month_range(month)

    expenses = db.query(Expense).filter(
        Expense.date >= first,
        Expense.date <= last,
        Expense.is_income == False,
    ).order_by(Expense.date).all()

    # Group by day
    daily: dict[str, float] = defaultdict(float)
    for e in expenses:
        daily[e.date.isoformat()] += e.amount

    # Build cumulative series
    today = date.today()
    days_in_month = (last - first).days + 1
    total_budget = sum(
        b.monthly_limit for b in db.query(MonthlyBudget).filter(
            MonthlyBudget.year_month.is_(None),
            MonthlyBudget.category != "Income",
        ).all()
    )

    cumulative = 0.0
    result = []
    for i in range(days_in_month):
        d = first + timedelta(days=i)
        if d > today:
            break
        cumulative += daily.get(d.isoformat(), 0)
        burn_rate = total_budget * (i + 1) / days_in_month if total_budget > 0 else 0
        result.append({
            "date": d.isoformat(),
            "daily": round(daily.get(d.isoformat(), 0), 2),
            "cumulative": round(cumulative, 2),
            "budget_burn": round(burn_rate, 2),
        })

    return result


@app.get("/api/dashboard/top-merchants")
def top_merchants(month: Optional[str] = None, db: Session = Depends(get_db)):
    month = month or _current_month()
    first, last = _month_range(month)

    expenses = db.query(Expense).filter(
        Expense.date >= first,
        Expense.date <= last,
        Expense.is_income == False,
    ).all()

    merchant_totals: dict[str, float] = defaultdict(float)
    merchant_counts: dict[str, int] = defaultdict(int)
    for e in expenses:
        merchant_totals[e.description] += e.amount
        merchant_counts[e.description] += 1

    sorted_merchants = sorted(merchant_totals.items(), key=lambda x: x[1], reverse=True)[:10]
    return [
        {
            "merchant": m,
            "total": round(amt, 2),
            "count": merchant_counts[m],
        }
        for m, amt in sorted_merchants
    ]


@app.get("/api/dashboard/alerts")
def get_alerts(month: Optional[str] = None, db: Session = Depends(get_db)):
    month = month or _current_month()
    alerts = []

    # Category spikes & budget breaches
    breakdown = category_breakdown(month, db)
    for row in breakdown:
        if row["over_budget"] and row["budget_limit"]:
            alerts.append({
                "id": f"budget_{row['category']}_{month}",
                "type": "budget_breach",
                "severity": "red",
                "title": f"Budget exceeded: {row['category']}",
                "message": f"Spent R{row['this_month']:,.2f} vs budget R{row['budget_limit']:,.2f}",
            })
        elif row["spike"]:
            alerts.append({
                "id": f"spike_{row['category']}_{month}",
                "type": "category_spike",
                "severity": "amber",
                "title": f"Spending spike: {row['category']}",
                "message": f"R{row['this_month']:,.2f} this month vs 3-month avg R{row['avg_3month']:,.2f}",
            })

    # Uncategorised
    first, last = _month_range(month)
    uncategorised_count = db.query(Expense).filter(
        Expense.date >= first,
        Expense.date <= last,
        Expense.category.in_(["Uncategorised", "Other"]),
    ).count()
    if uncategorised_count > 0:
        alerts.append({
            "id": f"uncategorised_{month}",
            "type": "uncategorised",
            "severity": "amber",
            "title": f"{uncategorised_count} uncategorised transactions",
            "message": "Review and assign categories for accurate tracking",
        })

    # Unusual transactions
    first, last = _month_range(month)
    expenses = db.query(Expense).filter(
        Expense.date >= first, Expense.date <= last, Expense.is_income == False
    ).all()

    # Get historical average per category
    three_months_ago = first - timedelta(days=90)
    historical = db.query(Expense).filter(
        Expense.date >= three_months_ago,
        Expense.date < first,
        Expense.is_income == False,
    ).all()

    cat_amounts: dict[str, list[float]] = defaultdict(list)
    for e in historical:
        cat_amounts[e.category].append(e.amount)

    for e in expenses:
        amounts = cat_amounts.get(e.category, [])
        if amounts:
            avg = sum(amounts) / len(amounts)
            if e.amount > avg * 2 and e.amount > 500:
                alerts.append({
                    "id": f"unusual_{e.id}",
                    "type": "unusual_transaction",
                    "severity": "amber",
                    "title": f"Unusual transaction: {e.description}",
                    "message": f"R{e.amount:,.2f} is more than 2x the avg for {e.category} (avg: R{avg:,.2f})",
                })

    return alerts


# ---------------------------------------------------------------------------
# Balance
# ---------------------------------------------------------------------------

class BalanceIn(BaseModel):
    actual_balance: float
    entry_date: Optional[str] = None
    notes: Optional[str] = None


@app.post("/api/balance")
def save_balance(body: BalanceIn, db: Session = Depends(get_db)):
    entry_date = (
        datetime.strptime(body.entry_date, "%Y-%m-%d").date()
        if body.entry_date
        else date.today()
    )
    month = entry_date.strftime("%Y-%m")
    first, last = _month_range(month)

    # Calculate expected balance
    opening_setting = db.query(AppSettings).filter(AppSettings.key == "opening_balance").first()
    opening_balance = float(opening_setting.value) if opening_setting else 0

    income = db.query(Expense).filter(
        Expense.date >= first, Expense.date <= entry_date, Expense.is_income == True
    ).all()
    expenses = db.query(Expense).filter(
        Expense.date >= first, Expense.date <= entry_date, Expense.is_income == False
    ).all()

    total_income = sum(e.amount for e in income)
    total_expenses = sum(e.amount for e in expenses)
    expected = opening_balance + total_income - total_expenses

    entry = db.query(BalanceEntry).filter(BalanceEntry.entry_date == entry_date).first()
    if entry:
        entry.actual_balance = body.actual_balance
        entry.expected_balance = round(expected, 2)
        entry.notes = body.notes
    else:
        entry = BalanceEntry(
            entry_date=entry_date,
            actual_balance=body.actual_balance,
            expected_balance=round(expected, 2),
            notes=body.notes,
        )
        db.add(entry)
    db.commit()

    return {
        "actual_balance": body.actual_balance,
        "expected_balance": round(expected, 2),
        "difference": round(body.actual_balance - expected, 2),
    }


@app.get("/api/balance")
def get_balance(month: Optional[str] = None, db: Session = Depends(get_db)):
    month = month or _current_month()
    today = date.today()
    first, last = _month_range(month)

    # Latest balance entry for this month
    entry = db.query(BalanceEntry).filter(
        BalanceEntry.entry_date >= first,
        BalanceEntry.entry_date <= last,
    ).order_by(BalanceEntry.entry_date.desc()).first()

    opening_setting = db.query(AppSettings).filter(AppSettings.key == "opening_balance").first()
    opening_balance = float(opening_setting.value) if opening_setting else 0

    calc_to = min(today, last)
    income = db.query(Expense).filter(
        Expense.date >= first, Expense.date <= calc_to, Expense.is_income == True
    ).all()
    expenses = db.query(Expense).filter(
        Expense.date >= first, Expense.date <= calc_to, Expense.is_income == False
    ).all()

    total_income = sum(e.amount for e in income)
    total_expenses = sum(e.amount for e in expenses)
    expected = opening_balance + total_income - total_expenses

    # Budget progress
    total_budget = sum(
        b.monthly_limit for b in db.query(MonthlyBudget).filter(
            MonthlyBudget.year_month.is_(None),
            MonthlyBudget.category != "Income",
        ).all()
    )
    days_in_month = (last - first).days + 1
    days_elapsed = min((today - first).days + 1, days_in_month)
    pct_month = days_elapsed / days_in_month
    pct_budget = total_expenses / total_budget if total_budget > 0 else 0

    return {
        "month": month,
        "actual_balance": entry.actual_balance if entry else None,
        "expected_balance": round(expected, 2),
        "difference": round(entry.actual_balance - expected, 2) if entry else None,
        "opening_balance": opening_balance,
        "total_income": round(total_income, 2),
        "total_expenses": round(total_expenses, 2),
        "pct_month_elapsed": round(pct_month, 3),
        "pct_budget_used": round(pct_budget, 3),
        "total_budget": round(total_budget, 2),
    }


# ---------------------------------------------------------------------------
# Trends
# ---------------------------------------------------------------------------

@app.get("/api/trends/monthly")
def monthly_trends(months: int = 12, db: Session = Depends(get_db)):
    current = _current_month()
    month_list = [current] + _prev_months(current, months - 1)
    month_list.sort()

    result = []
    for m in month_list:
        first, last = _month_range(m)
        expenses = db.query(Expense).filter(
            Expense.date >= first, Expense.date <= last, Expense.is_income == False
        ).all()
        by_cat: dict[str, float] = defaultdict(float)
        for e in expenses:
            by_cat[e.category] += e.amount
        result.append({"month": m, "categories": dict(by_cat)})

    # Collect all category names
    all_cats = sorted(set(cat for row in result for cat in row["categories"]))
    return {"months": result, "categories": all_cats}


@app.get("/api/trends/mom-change")
def mom_change(months: int = 6, db: Session = Depends(get_db)):
    current = _current_month()
    month_list = [current] + _prev_months(current, months - 1)
    month_list.sort()

    monthly_totals = {}
    for m in month_list:
        first, last = _month_range(m)
        expenses = db.query(Expense).filter(
            Expense.date >= first, Expense.date <= last, Expense.is_income == False
        ).all()
        by_cat: dict[str, float] = defaultdict(float)
        for e in expenses:
            by_cat[e.category] += e.amount
        monthly_totals[m] = dict(by_cat)

    all_cats = sorted(set(cat for totals in monthly_totals.values() for cat in totals))
    rows = []
    for cat in all_cats:
        row = {"category": cat}
        for i, m in enumerate(month_list):
            this = monthly_totals[m].get(cat, 0)
            prev = monthly_totals[month_list[i - 1]].get(cat, 0) if i > 0 else None
            row[m] = round(this, 2)
            if prev is not None and prev > 0:
                row[f"{m}_change"] = round((this - prev) / prev * 100, 1)
            else:
                row[f"{m}_change"] = None
        rows.append(row)

    return {"months": month_list, "rows": rows}


@app.get("/api/trends/biggest-movers")
def biggest_movers(db: Session = Depends(get_db)):
    current = _current_month()
    prev3 = _prev_months(current, 3)

    current_first, current_last = _month_range(current)
    current_exp = db.query(Expense).filter(
        Expense.date >= current_first, Expense.date <= current_last, Expense.is_income == False
    ).all()
    current_by_cat: dict[str, float] = defaultdict(float)
    for e in current_exp:
        current_by_cat[e.category] += e.amount

    avg_by_cat: dict[str, float] = defaultdict(float)
    for pm in prev3:
        pf, pl = _month_range(pm)
        pexp = db.query(Expense).filter(
            Expense.date >= pf, Expense.date <= pl, Expense.is_income == False
        ).all()
        for e in pexp:
            avg_by_cat[e.category] += e.amount / 3

    all_cats = set(current_by_cat) | set(avg_by_cat)
    movers = []
    for cat in all_cats:
        curr = current_by_cat.get(cat, 0)
        avg = avg_by_cat.get(cat, 0)
        change = curr - avg
        pct = (change / avg * 100) if avg > 0 else 0
        movers.append({
            "category": cat,
            "current": round(curr, 2),
            "avg_3month": round(avg, 2),
            "change": round(change, 2),
            "pct_change": round(pct, 1),
        })

    movers.sort(key=lambda x: abs(x["change"]), reverse=True)
    return movers[:8]


@app.get("/api/trends/annual")
def annual_totals(db: Session = Depends(get_db)):
    current = _current_month()
    month_list = [current] + _prev_months(current, 11)

    by_cat: dict[str, float] = defaultdict(float)
    monthly_by_cat: dict[str, dict[str, float]] = defaultdict(lambda: defaultdict(float))

    for m in month_list:
        first, last = _month_range(m)
        expenses = db.query(Expense).filter(
            Expense.date >= first, Expense.date <= last, Expense.is_income == False
        ).all()
        for e in expenses:
            by_cat[e.category] += e.amount
            monthly_by_cat[e.category][m] += e.amount

    sorted_months = sorted(month_list)
    result = []
    for cat, total in sorted(by_cat.items(), key=lambda x: x[1], reverse=True):
        sparkline = [round(monthly_by_cat[cat].get(m, 0), 2) for m in sorted_months]
        result.append({
            "category": cat,
            "annual_total": round(total, 2),
            "sparkline": sparkline,
            "months": sorted_months,
        })
    return result


# ---------------------------------------------------------------------------
# Categories
# ---------------------------------------------------------------------------

BUILT_IN_CATEGORIES = [
    "Groceries", "Dining & Takeaways", "Transport & Fuel", "Insurance",
    "Medical & Health", "Utilities & Subscriptions", "Entertainment",
    "Education", "Clothing & Personal Care", "Home & Garden",
    "Banking & Fees", "Transfers & Savings", "Income", "Other", "Uncategorised",
]


@app.get("/api/categories")
def list_categories(db: Session = Depends(get_db)):
    from sqlalchemy import func
    counts = dict(
        db.query(Expense.category, func.count(Expense.id))
        .group_by(Expense.category)
        .all()
    )
    budgets = {
        b.category: b.monthly_limit
        for b in db.query(MonthlyBudget).filter(MonthlyBudget.year_month.is_(None)).all()
    }
    rules_by_cat: dict[str, list[str]] = defaultdict(list)
    for r in db.query(CategoryRule).all():
        rules_by_cat[r.category].append(r.keyword_pattern)

    all_cats = set(counts) | set(BUILT_IN_CATEGORIES) | set(budgets)
    result = []
    for cat in sorted(all_cats):
        result.append({
            "name": cat,
            "transaction_count": counts.get(cat, 0),
            "budget_limit": budgets.get(cat),
            "keyword_rules": rules_by_cat.get(cat, []),
        })
    return result


class CategoryRename(BaseModel):
    new_name: str


@app.put("/api/categories/{name}/rename")
def rename_category(name: str, body: CategoryRename, db: Session = Depends(get_db)):
    db.query(Expense).filter(Expense.category == name).update({"category": body.new_name})
    db.query(CategoryRule).filter(CategoryRule.category == name).update({"category": body.new_name})
    db.query(MonthlyBudget).filter(MonthlyBudget.category == name).update({"category": body.new_name})
    db.commit()
    return {"ok": True}


class MergeRequest(BaseModel):
    source_categories: list[str]
    target_category: str


@app.post("/api/categories/merge")
def merge_categories(body: MergeRequest, db: Session = Depends(get_db)):
    for src in body.source_categories:
        db.query(Expense).filter(Expense.category == src).update({"category": body.target_category})
        db.query(CategoryRule).filter(CategoryRule.category == src).update({"category": body.target_category})
        db.query(MonthlyBudget).filter(MonthlyBudget.category == src).delete()
    db.commit()
    return {"ok": True, "merged": len(body.source_categories)}


# ---------------------------------------------------------------------------
# Budgets
# ---------------------------------------------------------------------------

class BudgetIn(BaseModel):
    category: str
    monthly_limit: float
    year_month: Optional[str] = None


@app.get("/api/budgets")
def list_budgets(year_month: Optional[str] = None, db: Session = Depends(get_db)):
    q = db.query(MonthlyBudget)
    if year_month:
        q = q.filter(MonthlyBudget.year_month == year_month)
    else:
        q = q.filter(MonthlyBudget.year_month.is_(None))
    return [
        {
            "id": b.id,
            "category": b.category,
            "monthly_limit": b.monthly_limit,
            "year_month": b.year_month,
        }
        for b in q.all()
    ]


@app.post("/api/budgets")
def create_budget(body: BudgetIn, db: Session = Depends(get_db)):
    existing = db.query(MonthlyBudget).filter(
        MonthlyBudget.category == body.category,
        MonthlyBudget.year_month == body.year_month,
    ).first()
    if existing:
        existing.monthly_limit = body.monthly_limit
    else:
        db.add(MonthlyBudget(
            category=body.category,
            monthly_limit=body.monthly_limit,
            year_month=body.year_month,
        ))
    db.commit()
    return {"ok": True}


@app.delete("/api/budgets/{budget_id}")
def delete_budget(budget_id: int, db: Session = Depends(get_db)):
    b = db.query(MonthlyBudget).filter(MonthlyBudget.id == budget_id).first()
    if not b:
        raise HTTPException(404)
    db.delete(b)
    db.commit()
    return {"ok": True}


# ---------------------------------------------------------------------------
# Category Rules
# ---------------------------------------------------------------------------

class RuleIn(BaseModel):
    keyword_pattern: str
    category: str


@app.get("/api/rules")
def list_rules(db: Session = Depends(get_db)):
    return [
        {
            "id": r.id,
            "keyword_pattern": r.keyword_pattern,
            "category": r.category,
            "match_count": r.match_count,
            "last_used": r.last_used.isoformat() if r.last_used else None,
        }
        for r in db.query(CategoryRule).order_by(CategoryRule.match_count.desc()).all()
    ]


@app.post("/api/rules")
def create_rule(body: RuleIn, db: Session = Depends(get_db)):
    existing = db.query(CategoryRule).filter(
        CategoryRule.keyword_pattern == body.keyword_pattern
    ).first()
    if existing:
        existing.category = body.category
    else:
        db.add(CategoryRule(keyword_pattern=body.keyword_pattern, category=body.category))
    db.commit()
    return {"ok": True}


@app.put("/api/rules/{rule_id}")
def update_rule(rule_id: int, body: RuleIn, db: Session = Depends(get_db)):
    r = db.query(CategoryRule).filter(CategoryRule.id == rule_id).first()
    if not r:
        raise HTTPException(404)
    r.keyword_pattern = body.keyword_pattern
    r.category = body.category
    db.commit()
    return {"ok": True}


@app.delete("/api/rules/{rule_id}")
def delete_rule(rule_id: int, db: Session = Depends(get_db)):
    r = db.query(CategoryRule).filter(CategoryRule.id == rule_id).first()
    if not r:
        raise HTTPException(404)
    db.delete(r)
    db.commit()
    return {"ok": True}


# ---------------------------------------------------------------------------
# Upload
# ---------------------------------------------------------------------------

@app.post("/api/upload/preview")
async def upload_preview(file: UploadFile = File(...)):
    content = await file.read()
    try:
        result = preview_file(content, file.filename)
        result["filename"] = file.filename
        result["content_b64"] = __import__("base64").b64encode(content).decode()
        return result
    except Exception as e:
        raise HTTPException(400, str(e))


@app.post("/api/upload/import")
async def upload_import(
    file: UploadFile = File(...),
    date_col: str = Form(...),
    desc_col: str = Form(...),
    amount_col: str = Form(None),
    debit_col: str = Form(None),
    credit_col: str = Form(None),
    db: Session = Depends(get_db),
):
    content = await file.read()
    mapping = {
        "date": date_col or None,
        "description": desc_col or None,
        "amount": amount_col or None,
        "debit": debit_col or None,
        "credit": credit_col or None,
    }
    try:
        result = import_transactions(content, file.filename, mapping, db, file.filename)
        return result
    except Exception as e:
        raise HTTPException(400, str(e))


# ---------------------------------------------------------------------------
# Settings
# ---------------------------------------------------------------------------

@app.get("/api/settings")
def get_settings(db: Session = Depends(get_db)):
    settings = db.query(AppSettings).all()
    return {s.key: s.value for s in settings}


class SettingsUpdate(BaseModel):
    settings: dict


@app.put("/api/settings")
def update_settings(body: SettingsUpdate, db: Session = Depends(get_db)):
    for key, value in body.settings.items():
        s = db.query(AppSettings).filter(AppSettings.key == key).first()
        if s:
            s.value = str(value)
        else:
            db.add(AppSettings(key=key, value=str(value)))
    db.commit()
    return {"ok": True}


# ---------------------------------------------------------------------------
# Export
# ---------------------------------------------------------------------------

@app.get("/api/export/csv")
def export_csv(
    month: Optional[str] = None,
    category: Optional[str] = None,
    db: Session = Depends(get_db),
):
    q = db.query(Expense)
    if month:
        first, last = _month_range(month)
        q = q.filter(Expense.date >= first, Expense.date <= last)
    if category:
        q = q.filter(Expense.category == category)
    expenses = q.order_by(Expense.date).all()

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(["Date", "Description", "Amount", "Category", "Subcategory", "Is Income", "Source File"])
    for e in expenses:
        writer.writerow([
            e.date.strftime("%d/%m/%Y") if e.date else "",
            e.description,
            e.amount,
            e.category,
            e.subcategory or "",
            "Yes" if e.is_income else "No",
            e.source_file or "",
        ])

    output.seek(0)
    filename = f"expenses_{month or 'all'}.csv"
    return StreamingResponse(
        io.BytesIO(output.getvalue().encode()),
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename={filename}"},
    )


# ---------------------------------------------------------------------------
# Static files (frontend)
# ---------------------------------------------------------------------------

STATIC_DIR = os.path.join(os.path.dirname(__file__), "..", "frontend", "dist")
if os.path.isdir(STATIC_DIR):
    app.mount("/", StaticFiles(directory=STATIC_DIR, html=True), name="static")
