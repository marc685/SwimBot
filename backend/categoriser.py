from __future__ import annotations
import re
from datetime import datetime
from typing import Optional
from sqlalchemy.orm import Session
from database import CategoryRule, Expense


CATEGORY_RULES_SEED = [
    # Groceries
    ("woolworths", "Groceries"),
    ("woolies", "Groceries"),
    ("checkers", "Groceries"),
    ("pick n pay", "Groceries"),
    ("pnp", "Groceries"),
    ("spar", "Groceries"),
    ("food lover", "Groceries"),
    ("fruit & veg", "Groceries"),
    ("fresh stop", "Groceries"),
    ("cambridge food", "Groceries"),
    # Dining & Takeaways
    ("steers", "Dining & Takeaways"),
    ("kfc", "Dining & Takeaways"),
    ("mcdonalds", "Dining & Takeaways"),
    ("mcdonald", "Dining & Takeaways"),
    ("nandos", "Dining & Takeaways"),
    ("nando", "Dining & Takeaways"),
    ("debonairs", "Dining & Takeaways"),
    ("roman's pizza", "Dining & Takeaways"),
    ("pizza hut", "Dining & Takeaways"),
    ("ocean basket", "Dining & Takeaways"),
    ("uber eats", "Dining & Takeaways"),
    ("mr delivery", "Dining & Takeaways"),
    ("mr d ", "Dining & Takeaways"),
    ("mrd food", "Dining & Takeaways"),
    ("mugg & bean", "Dining & Takeaways"),
    ("wimpy", "Dining & Takeaways"),
    ("spur", "Dining & Takeaways"),
    ("the braai", "Dining & Takeaways"),
    ("tashas", "Dining & Takeaways"),
    # Transport & Fuel
    ("bp ", "Transport & Fuel"),
    ("shell ", "Transport & Fuel"),
    ("engen", "Transport & Fuel"),
    ("sasol", "Transport & Fuel"),
    ("caltex", "Transport & Fuel"),
    ("total ", "Transport & Fuel"),
    ("astron", "Transport & Fuel"),
    ("uber ", "Transport & Fuel"),
    ("bolt ", "Transport & Fuel"),
    ("indriver", "Transport & Fuel"),
    ("e-toll", "Transport & Fuel"),
    ("sanral", "Transport & Fuel"),
    ("gautrain", "Transport & Fuel"),
    ("myciti", "Transport & Fuel"),
    # Insurance
    ("discovery life", "Insurance"),
    ("old mutual", "Insurance"),
    ("sanlam", "Insurance"),
    ("momentum life", "Insurance"),
    ("outsurance", "Insurance"),
    ("1life", "Insurance"),
    ("dialdirect", "Insurance"),
    ("miway", "Insurance"),
    ("king price", "Insurance"),
    ("hollard", "Insurance"),
    ("auto & general", "Insurance"),
    # Medical & Health
    ("discovery health", "Medical & Health"),
    ("medshield", "Medical & Health"),
    ("bonitas", "Medical & Health"),
    ("clicks clinic", "Medical & Health"),
    ("dischem pharmacy", "Medical & Health"),
    ("pharmacy", "Medical & Health"),
    ("clicks pharmacy", "Medical & Health"),
    ("life healthcare", "Medical & Health"),
    ("mediclinic", "Medical & Health"),
    ("netcare", "Medical & Health"),
    ("gym", "Medical & Health"),
    ("virgin active", "Medical & Health"),
    ("planet fitness", "Medical & Health"),
    ("curve gym", "Medical & Health"),
    # Utilities & Subscriptions
    ("netflix", "Utilities & Subscriptions"),
    ("dstv", "Utilities & Subscriptions"),
    ("showmax", "Utilities & Subscriptions"),
    ("spotify", "Utilities & Subscriptions"),
    ("apple music", "Utilities & Subscriptions"),
    ("telkom", "Utilities & Subscriptions"),
    ("mtn", "Utilities & Subscriptions"),
    ("vodacom", "Utilities & Subscriptions"),
    ("cell c", "Utilities & Subscriptions"),
    ("rain ", "Utilities & Subscriptions"),
    ("afrihost", "Utilities & Subscriptions"),
    ("webafrica", "Utilities & Subscriptions"),
    ("city of johannesburg", "Utilities & Subscriptions"),
    ("city of cape town", "Utilities & Subscriptions"),
    ("municipality", "Utilities & Subscriptions"),
    ("eskom", "Utilities & Subscriptions"),
    ("prepaid electricity", "Utilities & Subscriptions"),
    ("microsoft 365", "Utilities & Subscriptions"),
    ("adobe", "Utilities & Subscriptions"),
    ("amazon prime", "Utilities & Subscriptions"),
    ("youtube premium", "Utilities & Subscriptions"),
    # Entertainment
    ("ster kinekor", "Entertainment"),
    ("nu metro", "Entertainment"),
    ("computicket", "Entertainment"),
    ("ticket pro", "Entertainment"),
    ("big concerts", "Entertainment"),
    # Education
    ("school fees", "Education"),
    ("university", "Education"),
    ("udemy", "Education"),
    ("coursera", "Education"),
    ("wits", "Education"),
    ("uct ", "Education"),
    ("damelin", "Education"),
    ("varsity college", "Education"),
    # Clothing & Personal Care
    ("mr price", "Clothing & Personal Care"),
    ("woolworths clothing", "Clothing & Personal Care"),
    ("h&m", "Clothing & Personal Care"),
    ("zara", "Clothing & Personal Care"),
    ("edgars", "Clothing & Personal Care"),
    ("ackermans", "Clothing & Personal Care"),
    ("truworths", "Clothing & Personal Care"),
    ("foschini", "Clothing & Personal Care"),
    ("clicks ", "Clothing & Personal Care"),
    ("dischem ", "Clothing & Personal Care"),
    ("hair ", "Clothing & Personal Care"),
    ("salon", "Clothing & Personal Care"),
    # Home & Garden
    ("builders warehouse", "Home & Garden"),
    ("game ", "Home & Garden"),
    ("makro", "Home & Garden"),
    ("leroy merlin", "Home & Garden"),
    ("mica ", "Home & Garden"),
    ("mr hardware", "Home & Garden"),
    ("incredible connection", "Home & Garden"),
    ("hirsch", "Home & Garden"),
    ("furniture city", "Home & Garden"),
    ("lewis ", "Home & Garden"),
    # Banking & Fees
    ("service fee", "Banking & Fees"),
    ("bank charge", "Banking & Fees"),
    ("monthly fee", "Banking & Fees"),
    ("fnb fee", "Banking & Fees"),
    ("nedbank fee", "Banking & Fees"),
    ("standard bank fee", "Banking & Fees"),
    ("absa fee", "Banking & Fees"),
    ("capitec fee", "Banking & Fees"),
    ("interest charged", "Banking & Fees"),
    ("overdraft", "Banking & Fees"),
    ("atm fee", "Banking & Fees"),
    # Transfers & Savings
    ("savings", "Transfers & Savings"),
    ("investment", "Transfers & Savings"),
    ("transfer to", "Transfers & Savings"),
    ("easy equities", "Transfers & Savings"),
    ("etf ", "Transfers & Savings"),
    ("unit trust", "Transfers & Savings"),
    ("retirement annuity", "Transfers & Savings"),
    # Income
    ("salary", "Income"),
    ("wage", "Income"),
    ("payment received", "Income"),
    ("commission", "Income"),
    ("bonus", "Income"),
    ("freelance", "Income"),
    ("invoice", "Income"),
    ("rental income", "Income"),
]


def seed_rules(db: Session):
    existing = {r.keyword_pattern for r in db.query(CategoryRule).all()}
    for pattern, category in CATEGORY_RULES_SEED:
        if pattern not in existing:
            db.add(CategoryRule(keyword_pattern=pattern, category=category))
    db.commit()


def categorise(description: str, db: Session) -> tuple[str, float]:
    """Returns (category, confidence) for a description."""
    desc_lower = description.lower()

    # Rule-based first pass
    rules = db.query(CategoryRule).order_by(CategoryRule.match_count.desc()).all()
    for rule in rules:
        if rule.keyword_pattern.lower() in desc_lower:
            return rule.category, 0.95

    # ML second pass using historical data
    ml_result = _ml_categorise(description, db)
    if ml_result:
        return ml_result, 0.75

    return "Other", 0.3


def _ml_categorise(description: str, db: Session) -> Optional[str]:
    try:
        from sklearn.feature_extraction.text import TfidfVectorizer
        from sklearn.metrics.pairwise import cosine_similarity
        import numpy as np

        # Get all categorised expenses (not Uncategorised/Other)
        expenses = db.query(Expense).filter(
            Expense.category.notin_(["Uncategorised", "Other"])
        ).all()

        if len(expenses) < 5:
            return None

        descriptions = [e.description for e in expenses]
        categories = [e.category for e in expenses]

        vectorizer = TfidfVectorizer(ngram_range=(1, 2), min_df=1)
        tfidf_matrix = vectorizer.fit_transform(descriptions)
        query_vec = vectorizer.transform([description])

        similarities = cosine_similarity(query_vec, tfidf_matrix)[0]
        top_indices = np.argsort(similarities)[::-1][:3]

        top_cats = [categories[i] for i in top_indices if similarities[i] > 0.7]
        if not top_cats:
            return None

        # Majority vote
        from collections import Counter
        votes = Counter(top_cats)
        top_cat, count = votes.most_common(1)[0]
        if count >= len(top_cats) / 2:
            return top_cat
    except Exception:
        pass
    return None


def learn_from_correction(description: str, category: str, db: Session):
    """Update rules when user corrects a category."""
    desc_lower = description.lower()
    # Extract a meaningful keyword (first 2-3 words)
    words = desc_lower.split()[:3]
    keyword = " ".join(words).strip()

    if len(keyword) < 3:
        return

    existing = db.query(CategoryRule).filter(
        CategoryRule.keyword_pattern == keyword
    ).first()

    if existing:
        existing.category = category
        existing.match_count += 1
        existing.last_used = datetime.utcnow()
    else:
        db.add(CategoryRule(
            keyword_pattern=keyword,
            category=category,
            match_count=1,
            last_used=datetime.utcnow()
        ))
    db.commit()
