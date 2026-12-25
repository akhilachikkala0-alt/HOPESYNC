"""Deterministic decimal-precision financial calculation engine for HopeSync.

All monetary calculations use Python's decimal.Decimal with high intermediate
precision (28 digits) and ZERO intermediate rounding. Only final displayed
currency and percentage outputs are rounded to 2 decimal places using
ROUND_HALF_UP.

CLI protocol:
  Reads a JSON payload from stdin and writes a JSON response to stdout.
  Supported modes:
    - "summary" (default): computes exact totals, status, margin, daily
      averages, monthly series, expense breakdown, and working-day prediction.
    - "validate_entry": validates a single candidate transaction and checks
      for exact duplicates against existing records.
"""

from __future__ import annotations

import calendar
import datetime
import json
import sys
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP, getcontext
from typing import Any, Dict, List, Optional, Tuple

# High-precision context so intermediate arithmetic never suffers float drift.
getcontext().prec = 28

TWO_DP = Decimal("0.01")
ZERO = Decimal("0.00")
ALLOWED_RECORD_TYPES = {"income", "expense", "savings"}
MIN_DAYS_FOR_PREDICTION = 2
DEFAULT_EXPECTED_WORKING_DAYS = 26


def round_currency(value: Decimal) -> Decimal:
    """Round a Decimal to 2 decimal places for final display only."""
    return value.quantize(TWO_DP, rounding=ROUND_HALF_UP)


def to_display_number(value: Decimal) -> float:
    """Convert a quantized 2-dp Decimal to JSON float for UI/charts."""
    return float(round_currency(value))


def to_display_str(value: Decimal) -> str:
    """Convert a Decimal to an exact 2-dp string (e.g., '1333.33')."""
    return str(round_currency(value))


def parse_decimal_amount(
    raw: Any,
    *,
    allow_zero: bool = True,
    field_name: str = "amount",
) -> Decimal:
    """Parse and strictly validate a monetary amount as exact Decimal."""
    if raw is None or isinstance(raw, bool):
        raise ValueError(f"{field_name} is required and must be a valid number.")

    text = str(raw).strip()
    if not text:
        raise ValueError(f"{field_name} cannot be empty.")

    try:
        dec = Decimal(text)
    except InvalidOperation as exc:
        raise ValueError(f"{field_name} must be a valid decimal number.") from exc

    if dec.is_nan() or dec.is_infinite():
        raise ValueError(f"{field_name} must be a finite number.")

    if dec < Decimal("0"):
        raise ValueError(f"{field_name} cannot be negative.")

    if not allow_zero and dec == Decimal("0"):
        raise ValueError(f"{field_name} must be greater than zero.")

    # Reject more than 2 decimal places so input precision matches INR paise.
    normalized = dec.normalize()
    exponent = normalized.as_tuple().exponent
    if isinstance(exponent, int) and exponent < -2:
        raise ValueError(f"{field_name} supports at most 2 decimal places (paise).")

    return dec.quantize(TWO_DP, rounding=ROUND_HALF_UP)


def validate_record_date(raw: Any) -> str:
    """Validate strict YYYY-MM-DD real calendar date."""
    if not isinstance(raw, str):
        raise ValueError("recordDate must be a YYYY-MM-DD string.")
    clean = raw.strip()
    if len(clean) != 10 or clean[4] != "-" or clean[7] != "-":
        raise ValueError("recordDate must use YYYY-MM-DD format.")
    try:
        parsed = datetime.date.fromisoformat(clean)
    except ValueError as exc:
        raise ValueError(f"Invalid calendar date: {clean}") from exc
    return parsed.isoformat()


def validate_month_key(raw: Optional[str]) -> Optional[str]:
    """Validate optional YYYY-MM month key."""
    if raw is None:
        return None
    clean = str(raw).strip()
    if not clean:
        return None
    if len(clean) != 7 or clean[4] != "-":
        raise ValueError("targetMonth must use YYYY-MM format.")
    year_str, month_str = clean.split("-")
    if not (year_str.isdigit() and month_str.isdigit()):
        raise ValueError("targetMonth must use YYYY-MM format.")
    year = int(year_str)
    month = int(month_str)
    if year < 1900 or year > 2100 or month < 1 or month > 12:
        raise ValueError(f"Invalid month: {clean}")
    return f"{year:04d}-{month:02d}"


def validate_working_days(raw: Any, days_in_month: int = 31) -> int:
    """Validate expected working days in a month (1..days_in_month)."""
    if raw is None or raw == "":
        return min(DEFAULT_EXPECTED_WORKING_DAYS, days_in_month)
    try:
        dec = Decimal(str(raw).strip())
    except InvalidOperation as exc:
        raise ValueError("expectedWorkingDays must be an integer between 1 and 31.") from exc
    if dec != dec.to_integral_value():
        raise ValueError("expectedWorkingDays must be a whole number.")
    value = int(dec)
    if value < 1 or value > 31:
        raise ValueError("expectedWorkingDays must be between 1 and 31.")
    return min(value, days_in_month)


def build_transaction_fingerprint(
    record_type: str,
    category: str,
    amount: Decimal,
    record_date: str,
    description: str,
) -> Tuple[str, str, str, str, str]:
    """Normalized key used to detect accidental duplicate transactions."""
    return (
        record_type.strip().lower(),
        " ".join(category.strip().lower().split()),
        str(amount.quantize(TWO_DP, rounding=ROUND_HALF_UP)),
        record_date.strip(),
        " ".join(description.strip().lower().split()),
    )


def validate_entry(
    entry: Dict[str, Any],
    existing_records: Optional[List[Dict[str, Any]]] = None,
    exclude_id: Optional[int] = None,
    allow_zero_amount: bool = False,
) -> Dict[str, Any]:
    """Validate a single transaction entry and optionally check duplicates."""
    record_type = str(entry.get("recordType", "")).strip().lower()
    if record_type not in ALLOWED_RECORD_TYPES:
        raise ValueError("Record type must be income, expense, or savings.")

    amount = parse_decimal_amount(
        entry.get("amount"),
        allow_zero=allow_zero_amount,
        field_name="Amount",
    )
    record_date = validate_record_date(entry.get("recordDate"))

    category = " ".join(str(entry.get("category", "")).strip().split())
    if not category:
        raise ValueError("Category is required.")
    category = category[:80]

    description = " ".join(str(entry.get("description", "")).strip().split())
    if not description:
        raise ValueError("Description is required.")
    description = description[:240]

    candidate_fp = build_transaction_fingerprint(
        record_type, category, amount, record_date, description
    )

    if existing_records:
        for existing in existing_records:
            existing_id = existing.get("id")
            if exclude_id is not None and existing_id == exclude_id:
                continue
            try:
                ex_type = str(existing.get("recordType", "")).strip().lower()
                ex_cat = str(existing.get("category", ""))
                ex_desc = str(existing.get("description", ""))
                ex_date = str(existing.get("recordDate", "")).strip()
                ex_amount = parse_decimal_amount(existing.get("amount"), allow_zero=True)
            except ValueError:
                continue
            if build_transaction_fingerprint(ex_type, ex_cat, ex_amount, ex_date, ex_desc) == candidate_fp:
                raise ValueError(
                    "Duplicate transaction detected: an identical record with the same type, "
                    "category, amount, date, and description already exists."
                )

    return {
        "valid": True,
        "record": {
            "recordType": record_type,
            "category": category,
            "amount": str(amount),
            "amountNumber": float(amount),
            "recordDate": record_date,
            "description": description,
        },
    }


def determine_status(net_profit: Decimal, has_business_activity: bool) -> str:
    """Return PROFIT, LOSS, BREAK-EVEN, or NO_DATA."""
    if not has_business_activity:
        return "NO_DATA"
    if net_profit > Decimal("0"):
        return "PROFIT"
    if net_profit < Decimal("0"):
        return "LOSS"
    return "BREAK-EVEN"


def compute_profit_margin(net_profit: Decimal, total_revenue: Decimal) -> Optional[Decimal]:
    """Compute Profit Margin (%) = (Net Profit / Total Revenue) * 100 safely."""
    if total_revenue == Decimal("0"):
        return None
    return (net_profit / total_revenue) * Decimal("100")


def compute_financial_summary(
    records: List[Dict[str, Any]],
    *,
    expected_working_days: int = DEFAULT_EXPECTED_WORKING_DAYS,
    target_month: Optional[str] = None,
    reject_duplicates: bool = False,
    allow_zero_amount: bool = True,
) -> Dict[str, Any]:
    """Compute exact financial summary and working-day monthly prediction."""
    if not isinstance(records, list):
        raise ValueError("records must be a list.")

    normalized_target_month = validate_month_key(target_month)
    # Validate working days broadly first (1..31); later capped to calendar days in target month.
    validated_working_days_global = validate_working_days(expected_working_days, 31)

    total_income = Decimal("0")
    total_expenses = Decimal("0")
    total_savings = Decimal("0")

    income_record_count = 0
    expense_record_count = 0
    savings_record_count = 0

    business_dates: set[str] = set()
    expense_by_category: Dict[str, Decimal] = {}
    monthly_buckets: Dict[str, Dict[str, Any]] = {}
    seen_fingerprints: set[Tuple[str, str, str, str, str]] = set()
    duplicate_count = 0

    for idx, rec in enumerate(records):
        if not isinstance(rec, dict):
            raise ValueError(f"Record at index {idx} must be an object.")

        record_type = str(rec.get("recordType", "")).strip().lower()
        if record_type not in ALLOWED_RECORD_TYPES:
            raise ValueError(
                f"Invalid recordType '{record_type}' at index {idx}. Must be income, expense, or savings."
            )

        amount = parse_decimal_amount(
            rec.get("amount"),
            allow_zero=allow_zero_amount,
            field_name=f"records[{idx}].amount",
        )
        record_date = validate_record_date(rec.get("recordDate"))
        category = " ".join(str(rec.get("category", "General")).strip().split()) or "General"
        description = " ".join(str(rec.get("description", "")).strip().split())

        if description:
            fp = build_transaction_fingerprint(record_type, category, amount, record_date, description)
            if fp in seen_fingerprints:
                duplicate_count += 1
                if reject_duplicates:
                    raise ValueError(
                        f"Duplicate transaction detected at index {idx} ({record_type}, {category}, "
                        f"₹{amount}, {record_date}, '{description}')."
                    )
            else:
                seen_fingerprints.add(fp)

        month_key = record_date[:7]
        if month_key not in monthly_buckets:
            monthly_buckets[month_key] = {
                "month": month_key,
                "income": Decimal("0"),
                "expenses": Decimal("0"),
                "savings": Decimal("0"),
                "businessDates": set(),
                "recordCount": 0,
            }
        bucket = monthly_buckets[month_key]
        bucket["recordCount"] += 1

        if record_type == "income":
            total_income += amount
            income_record_count += 1
            bucket["income"] += amount
            business_dates.add(record_date)
            bucket["businessDates"].add(record_date)
        elif record_type == "expense":
            total_expenses += amount
            expense_record_count += 1
            bucket["expenses"] += amount
            expense_by_category[category] = expense_by_category.get(category, Decimal("0")) + amount
            business_dates.add(record_date)
            bucket["businessDates"].add(record_date)
        elif record_type == "savings":
            # Savings are strictly separate from actual business expenses to prevent double-counting.
            total_savings += amount
            savings_record_count += 1
            bucket["savings"] += amount

    record_count = len(records)
    has_financial_records = record_count > 0
    has_business_activity = (income_record_count + expense_record_count) > 0

    # Exact formula: Net Profit = Total Revenue - Total Expenses
    net_profit = total_income - total_expenses
    status = determine_status(net_profit, has_business_activity)
    is_profit = net_profit >= Decimal("0")

    # Exact formula: Profit Margin (%) = (Net Profit / Total Revenue) * 100
    margin_unrounded = compute_profit_margin(net_profit, total_income)

    # Recorded business days = unique dates with income or expense records.
    recorded_business_days = len(business_dates)
    if recorded_business_days > 0:
        avg_daily_income_unrounded: Optional[Decimal] = total_income / Decimal(recorded_business_days)
        avg_daily_expenses_unrounded: Optional[Decimal] = total_expenses / Decimal(recorded_business_days)
    else:
        avg_daily_income_unrounded = None
        avg_daily_expenses_unrounded = None

    # Monthly series (all arithmetic unrounded until final output).
    monthly_series: List[Dict[str, Any]] = []
    for month_key in sorted(monthly_buckets.keys()):
        b = monthly_buckets[month_key]
        m_income: Decimal = b["income"]
        m_expenses: Decimal = b["expenses"]
        m_savings: Decimal = b["savings"]
        m_net = m_income - m_expenses
        m_days = len(b["businessDates"])
        m_margin = compute_profit_margin(m_net, m_income)
        m_status = determine_status(m_net, m_days > 0)
        m_avg_rev = (m_income / Decimal(m_days)) if m_days > 0 else None
        m_avg_exp = (m_expenses / Decimal(m_days)) if m_days > 0 else None

        monthly_series.append(
            {
                "month": month_key,
                "income": to_display_number(m_income),
                "incomeDecimal": to_display_str(m_income),
                "expenses": to_display_number(m_expenses),
                "expensesDecimal": to_display_str(m_expenses),
                "savings": to_display_number(m_savings),
                "savingsDecimal": to_display_str(m_savings),
                "netProfit": to_display_number(m_net),
                "netProfitDecimal": to_display_str(m_net),
                "status": m_status,
                "profitMarginPct": to_display_number(m_margin) if m_margin is not None else None,
                "recordedBusinessDays": m_days,
                "avgDailyRevenue": to_display_number(m_avg_rev) if m_avg_rev is not None else None,
                "avgDailyExpenses": to_display_number(m_avg_exp) if m_avg_exp is not None else None,
            }
        )

    # Expense breakdown sorted descending.
    expense_breakdown = [
        {
            "category": cat,
            "amount": to_display_number(amt),
            "amountDecimal": to_display_str(amt),
        }
        for cat, amt in sorted(expense_by_category.items(), key=lambda kv: kv[1], reverse=True)
    ]

    # Monthly prediction strictly using recorded business days & expected working days.
    if normalized_target_month:
        pred_month = normalized_target_month
    else:
        months_with_activity = sorted(
            [k for k, v in monthly_buckets.items() if len(v["businessDates"]) > 0]
        )
        pred_month = (
            months_with_activity[-1]
            if months_with_activity
            else datetime.date.today().strftime("%Y-%m")
        )

    p_year, p_month_num = int(pred_month[:4]), int(pred_month[5:7])
    days_in_month = calendar.monthrange(p_year, p_month_num)[1]
    effective_working_days = min(validated_working_days_global, days_in_month)

    pred_bucket = monthly_buckets.get(pred_month)
    if pred_bucket:
        p_actual_rev: Decimal = pred_bucket["income"]
        p_actual_exp: Decimal = pred_bucket["expenses"]
        p_recorded_days = len(pred_bucket["businessDates"])
    else:
        p_actual_rev = Decimal("0")
        p_actual_exp = Decimal("0")
        p_recorded_days = 0

    p_actual_profit = p_actual_rev - p_actual_exp
    p_remaining_working_days = max(0, effective_working_days - p_recorded_days)

    if p_recorded_days < MIN_DAYS_FOR_PREDICTION:
        prediction: Dict[str, Any] = {
            "month": pred_month,
            "daysInMonth": days_in_month,
            "expectedWorkingDays": effective_working_days,
            "recordedBusinessDays": p_recorded_days,
            "remainingWorkingDays": p_remaining_working_days,
            "minRequiredDays": MIN_DAYS_FOR_PREDICTION,
            "hasEnoughData": False,
            "message": "Not enough data to predict yet.",
            "actualMonthRevenue": to_display_number(p_actual_rev),
            "actualMonthRevenueDecimal": to_display_str(p_actual_rev),
            "actualMonthExpenses": to_display_number(p_actual_exp),
            "actualMonthExpensesDecimal": to_display_str(p_actual_exp),
            "actualMonthProfit": to_display_number(p_actual_profit),
            "actualMonthProfitDecimal": to_display_str(p_actual_profit),
            "avgDailyRevenue": (
                to_display_number(p_actual_rev / Decimal(p_recorded_days))
                if p_recorded_days > 0
                else None
            ),
            "avgDailyExpenses": (
                to_display_number(p_actual_exp / Decimal(p_recorded_days))
                if p_recorded_days > 0
                else None
            ),
            "remainingExpectedRevenue": None,
            "remainingExpectedExpenses": None,
            "predictedMonthlyRevenue": None,
            "predictedMonthlyRevenueDecimal": None,
            "predictedMonthlyExpenses": None,
            "predictedMonthlyExpensesDecimal": None,
            "predictedMonthlyProfit": None,
            "predictedMonthlyProfitDecimal": None,
            "predictedStatus": None,
        }
    else:
        # Unrounded Decimal averages MUST be used for intermediate calculations.
        p_avg_rev_unrounded = p_actual_rev / Decimal(p_recorded_days)
        p_avg_exp_unrounded = p_actual_exp / Decimal(p_recorded_days)

        # Remaining working-day projection added to actual recorded month totals.
        # When p_recorded_days <= effective_working_days, this equals avg * effective_working_days exactly.
        remaining_expected_rev = p_avg_rev_unrounded * Decimal(p_remaining_working_days)
        remaining_expected_exp = p_avg_exp_unrounded * Decimal(p_remaining_working_days)

        predicted_monthly_rev = p_actual_rev + remaining_expected_rev
        predicted_monthly_exp = p_actual_exp + remaining_expected_exp
        predicted_monthly_profit = predicted_monthly_rev - predicted_monthly_exp
        predicted_status = determine_status(predicted_monthly_profit, True)

        prediction = {
            "month": pred_month,
            "daysInMonth": days_in_month,
            "expectedWorkingDays": effective_working_days,
            "recordedBusinessDays": p_recorded_days,
            "remainingWorkingDays": p_remaining_working_days,
            "minRequiredDays": MIN_DAYS_FOR_PREDICTION,
            "hasEnoughData": True,
            "message": None,
            "actualMonthRevenue": to_display_number(p_actual_rev),
            "actualMonthRevenueDecimal": to_display_str(p_actual_rev),
            "actualMonthExpenses": to_display_number(p_actual_exp),
            "actualMonthExpensesDecimal": to_display_str(p_actual_exp),
            "actualMonthProfit": to_display_number(p_actual_profit),
            "actualMonthProfitDecimal": to_display_str(p_actual_profit),
            "avgDailyRevenue": to_display_number(p_avg_rev_unrounded),
            "avgDailyRevenueDecimal": to_display_str(p_avg_rev_unrounded),
            "avgDailyExpenses": to_display_number(p_avg_exp_unrounded),
            "avgDailyExpensesDecimal": to_display_str(p_avg_exp_unrounded),
            "remainingExpectedRevenue": to_display_number(remaining_expected_rev),
            "remainingExpectedRevenueDecimal": to_display_str(remaining_expected_rev),
            "remainingExpectedExpenses": to_display_number(remaining_expected_exp),
            "remainingExpectedExpensesDecimal": to_display_str(remaining_expected_exp),
            "predictedMonthlyRevenue": to_display_number(predicted_monthly_rev),
            "predictedMonthlyRevenueDecimal": to_display_str(predicted_monthly_rev),
            "predictedMonthlyExpenses": to_display_number(predicted_monthly_exp),
            "predictedMonthlyExpensesDecimal": to_display_str(predicted_monthly_exp),
            "predictedMonthlyProfit": to_display_number(predicted_monthly_profit),
            "predictedMonthlyProfitDecimal": to_display_str(predicted_monthly_profit),
            "predictedStatus": predicted_status,
        }

    return {
        "calculationEngine": "python-decimal-v1",
        "currency": "INR",
        "totalIncome": to_display_number(total_income),
        "totalIncomeDecimal": to_display_str(total_income),
        "totalExpenses": to_display_number(total_expenses),
        "totalExpensesDecimal": to_display_str(total_expenses),
        "totalSavings": to_display_number(total_savings),
        "totalSavingsDecimal": to_display_str(total_savings),
        "netProfitOrLoss": to_display_number(net_profit),
        "netProfitOrLossDecimal": to_display_str(net_profit),
        "status": status,
        "isProfit": is_profit,
        "profitMarginPct": to_display_number(margin_unrounded) if margin_unrounded is not None else None,
        "profitMarginDecimal": to_display_str(margin_unrounded) if margin_unrounded is not None else None,
        "recordedBusinessDays": recorded_business_days,
        "avgDailyRevenue": (
            to_display_number(avg_daily_income_unrounded)
            if avg_daily_income_unrounded is not None
            else None
        ),
        "avgDailyRevenueDecimal": (
            to_display_str(avg_daily_income_unrounded)
            if avg_daily_income_unrounded is not None
            else None
        ),
        "avgDailyExpenses": (
            to_display_number(avg_daily_expenses_unrounded)
            if avg_daily_expenses_unrounded is not None
            else None
        ),
        "avgDailyExpensesDecimal": (
            to_display_str(avg_daily_expenses_unrounded)
            if avg_daily_expenses_unrounded is not None
            else None
        ),
        "monthlySeries": monthly_series,
        "expenseBreakdown": expense_breakdown,
        "recordCount": record_count,
        "hasFinancialRecords": has_financial_records,
        "hasBusinessActivity": has_business_activity,
        "incomeRecordCount": income_record_count,
        "expenseRecordCount": expense_record_count,
        "savingsRecordCount": savings_record_count,
        "duplicateCount": duplicate_count,
        "expectedWorkingDays": validated_working_days_global,
        "prediction": prediction,
    }


def main() -> int:
    try:
        raw_stdin = sys.stdin.read()
        payload = json.loads(raw_stdin) if raw_stdin.strip() else {}
        mode = payload.get("mode", "summary")

        if mode == "validate_entry":
            result = validate_entry(
                payload.get("entry") or {},
                existing_records=payload.get("existingRecords") or [],
                exclude_id=payload.get("excludeId"),
                allow_zero_amount=bool(payload.get("allowZeroAmount", False)),
            )
            sys.stdout.write(json.dumps(result))
            return 0

        if mode == "summary":
            result = compute_financial_summary(
                payload.get("records") or [],
                expected_working_days=payload.get("expectedWorkingDays", DEFAULT_EXPECTED_WORKING_DAYS),
                target_month=payload.get("targetMonth"),
                reject_duplicates=bool(payload.get("rejectDuplicates", False)),
                allow_zero_amount=bool(payload.get("allowZeroAmount", True)),
            )
            sys.stdout.write(json.dumps(result))
            return 0

        raise ValueError(f"Unsupported mode: {mode}")
    except ValueError as exc:
        sys.stdout.write(json.dumps({"error": str(exc), "errorType": "validation"}))
        return 2
    except Exception as exc:  # pragma: no cover - defensive runtime guard
        sys.stdout.write(json.dumps({"error": str(exc), "errorType": "internal"}))
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
