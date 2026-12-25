"""Comprehensive unit tests for HopeSync deterministic Python financial engine."""

from __future__ import annotations

import json
import subprocess
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import financial_engine as fe


def rec(
    record_id: int,
    record_type: str,
    amount: str | float | int,
    record_date: str,
    category: str = "General",
    description: str = "",
) -> dict:
    return {
        "id": record_id,
        "recordType": record_type,
        "amount": amount,
        "recordDate": record_date,
        "category": category,
        "description": description or f"{record_type} on {record_date} #{record_id}",
    }


class TestFinancialEngine(unittest.TestCase):
    def test_prompt_example_validation(self) -> None:
        """Day 1: 2000/1200, Day 2: 2500/1500, Day 3: 1800/1300."""
        records = [
            rec(1, "income", "2000", "2026-12-01", "Sales", "Day 1 sales"),
            rec(2, "expense", "1200", "2026-12-01", "Stock", "Day 1 expenses"),
            rec(3, "income", "2500", "2026-12-02", "Sales", "Day 2 sales"),
            rec(4, "expense", "1500", "2026-12-02", "Stock", "Day 2 expenses"),
            rec(5, "income", "1800", "2026-12-03", "Sales", "Day 3 sales"),
            rec(6, "expense", "1300", "2026-12-03", "Stock", "Day 3 expenses"),
        ]
        summary = fe.compute_financial_summary(records, expected_working_days=26, target_month="2026-12")

        self.assertEqual(summary["totalIncomeDecimal"], "6300.00")
        self.assertEqual(summary["totalExpensesDecimal"], "4000.00")
        self.assertEqual(summary["netProfitOrLossDecimal"], "2300.00")
        self.assertEqual(summary["status"], "PROFIT")
        self.assertEqual(summary["profitMarginDecimal"], "36.51")
        self.assertEqual(summary["recordedBusinessDays"], 3)
        self.assertEqual(summary["avgDailyRevenueDecimal"], "2100.00")
        self.assertEqual(summary["avgDailyExpensesDecimal"], "1333.33")

        # Verify unrounded intermediate arithmetic on monthly prediction (26 working days):
        # Expenses = (4000 / 3) * 26 = 34666.6666... -> 34666.67 (NOT 1333.33 * 26 = 34666.58!)
        pred = summary["prediction"]
        self.assertTrue(pred["hasEnoughData"])
        self.assertEqual(pred["expectedWorkingDays"], 26)
        self.assertEqual(pred["recordedBusinessDays"], 3)
        self.assertEqual(pred["remainingWorkingDays"], 23)
        self.assertEqual(pred["predictedMonthlyRevenueDecimal"], "54600.00")
        self.assertEqual(pred["predictedMonthlyExpensesDecimal"], "34666.67")
        self.assertEqual(pred["predictedMonthlyProfitDecimal"], "19933.33")
        self.assertEqual(pred["predictedStatus"], "PROFIT")

    def test_case_01_income_greater_than_expenses(self) -> None:
        records = [
            rec(1, "income", "5000", "2026-11-01", "Sales"),
            rec(2, "expense", "3200", "2026-11-01", "Rent"),
        ]
        s = fe.compute_financial_summary(records)
        self.assertEqual(s["netProfitOrLossDecimal"], "1800.00")
        self.assertEqual(s["status"], "PROFIT")
        self.assertEqual(s["profitMarginDecimal"], "36.00")

    def test_case_02_expenses_greater_than_income(self) -> None:
        records = [
            rec(1, "income", "1500", "2026-11-01", "Sales"),
            rec(2, "expense", "2400", "2026-11-01", "Raw Material"),
        ]
        s = fe.compute_financial_summary(records)
        self.assertEqual(s["netProfitOrLossDecimal"], "-900.00")
        self.assertEqual(s["status"], "LOSS")
        self.assertFalse(s["isProfit"])
        self.assertEqual(s["profitMarginDecimal"], "-60.00")

    def test_case_03_income_equal_to_expenses(self) -> None:
        records = [
            rec(1, "income", "3000.00", "2026-11-01", "Sales"),
            rec(2, "expense", "3000.00", "2026-11-01", "Wages"),
        ]
        s = fe.compute_financial_summary(records)
        self.assertEqual(s["netProfitOrLossDecimal"], "0.00")
        self.assertEqual(s["status"], "BREAK-EVEN")
        self.assertEqual(s["profitMarginDecimal"], "0.00")

    def test_case_04_zero_income_safe_division(self) -> None:
        records = [
            rec(1, "expense", "1000", "2026-11-01", "Electricity"),
        ]
        s = fe.compute_financial_summary(records)
        self.assertEqual(s["totalIncomeDecimal"], "0.00")
        self.assertEqual(s["totalExpensesDecimal"], "1000.00")
        self.assertEqual(s["netProfitOrLossDecimal"], "-1000.00")
        self.assertEqual(s["status"], "LOSS")
        self.assertIsNone(s["profitMarginPct"])
        self.assertIsNone(s["profitMarginDecimal"])

    def test_case_05_zero_expenses(self) -> None:
        records = [
            rec(1, "income", "2500", "2026-11-01", "Service"),
        ]
        s = fe.compute_financial_summary(records)
        self.assertEqual(s["totalExpensesDecimal"], "0.00")
        self.assertEqual(s["netProfitOrLossDecimal"], "2500.00")
        self.assertEqual(s["status"], "PROFIT")
        self.assertEqual(s["profitMarginDecimal"], "100.00")

    def test_case_06_no_financial_records(self) -> None:
        s = fe.compute_financial_summary([])
        self.assertFalse(s["hasFinancialRecords"])
        self.assertFalse(s["hasBusinessActivity"])
        self.assertEqual(s["status"], "NO_DATA")
        self.assertEqual(s["totalIncomeDecimal"], "0.00")
        self.assertEqual(s["totalExpensesDecimal"], "0.00")
        self.assertEqual(s["netProfitOrLossDecimal"], "0.00")
        self.assertIsNone(s["profitMarginPct"])
        self.assertIsNone(s["avgDailyRevenue"])
        self.assertIsNone(s["avgDailyExpenses"])
        self.assertEqual(s["recordedBusinessDays"], 0)
        self.assertFalse(s["prediction"]["hasEnoughData"])
        self.assertEqual(s["prediction"]["message"], "Not enough data to predict yet.")

    def test_case_07_negative_input_values_rejected(self) -> None:
        with self.assertRaises(ValueError):
            fe.compute_financial_summary([rec(1, "income", "-500", "2026-11-01")])
        with self.assertRaises(ValueError):
            fe.compute_financial_summary([rec(2, "expense", "-0.01", "2026-11-01")])
        with self.assertRaises(ValueError):
            fe.validate_entry({
                "recordType": "income",
                "category": "Sales",
                "amount": "-100",
                "recordDate": "2026-11-01",
                "description": "Bad negative entry",
            })

    def test_case_08_duplicate_transactions_detected(self) -> None:
        existing = [
            rec(1, "expense", "450.50", "2026-11-02", "Raw Material", "Cotton thread pack"),
        ]
        # Case/whitespace normalized duplicate must be rejected
        with self.assertRaises(ValueError):
            fe.validate_entry(
                {
                    "recordType": "expense",
                    "category": "  raw   material ",
                    "amount": "450.5",
                    "recordDate": "2026-11-02",
                    "description": "cotton THREAD pack",
                },
                existing_records=existing,
            )
        # Updating the SAME record id must NOT falsely conflict with itself
        ok = fe.validate_entry(
            {
                "recordType": "expense",
                "category": "Raw Material",
                "amount": "450.50",
                "recordDate": "2026-11-02",
                "description": "Cotton thread pack",
            },
            existing_records=existing,
            exclude_id=1,
        )
        self.assertTrue(ok["valid"])
        # Batch duplicate detection
        with self.assertRaises(ValueError):
            fe.compute_financial_summary(
                [
                    rec(1, "income", "1000", "2026-11-02", "Sales", "Morning sales"),
                    rec(2, "income", "1000.00", "2026-11-02", "Sales", "Morning sales"),
                ],
                reject_duplicates=True,
            )

    def test_case_09_updated_financial_records_recalculate(self) -> None:
        ledger = [
            rec(1, "income", "2000", "2026-12-01", "Sales"),
            rec(2, "expense", "1200", "2026-12-01", "Stock"),
        ]
        before = fe.compute_financial_summary(ledger)
        self.assertEqual(before["netProfitOrLossDecimal"], "800.00")

        # Update record 2 expense from 1200 to 2500 -> switches PROFIT to LOSS
        ledger[1]["amount"] = "2500"
        after = fe.compute_financial_summary(ledger)
        self.assertEqual(after["netProfitOrLossDecimal"], "-500.00")
        self.assertEqual(after["status"], "LOSS")
        self.assertEqual(after["profitMarginDecimal"], "-25.00")

    def test_case_10_deleted_financial_records_recalculate(self) -> None:
        ledger = [
            rec(1, "income", "2000", "2026-12-01", "Sales"),
            rec(2, "expense", "1200", "2026-12-01", "Stock"),
            rec(3, "income", "1000", "2026-12-02", "Sales"),
        ]
        before = fe.compute_financial_summary(ledger)
        self.assertEqual(before["totalIncomeDecimal"], "3000.00")
        self.assertEqual(before["recordedBusinessDays"], 2)

        # Delete day 2 record -> recalculates totals and drops back to 1 recorded day
        ledger = [r for r in ledger if r["id"] != 3]
        after = fe.compute_financial_summary(ledger)
        self.assertEqual(after["totalIncomeDecimal"], "2000.00")
        self.assertEqual(after["netProfitOrLossDecimal"], "800.00")
        self.assertEqual(after["recordedBusinessDays"], 1)
        self.assertFalse(after["prediction"]["hasEnoughData"])
        self.assertEqual(after["prediction"]["message"], "Not enough data to predict yet.")

    def test_case_11_decimal_amounts_zero_float_drift(self) -> None:
        records = [
            rec(1, "income", "0.10", "2026-12-01", "Sales"),
            rec(2, "income", "0.20", "2026-12-01", "Sales"),
            rec(3, "income", "1250.75", "2026-12-02", "Sales"),
            rec(4, "expense", "749.25", "2026-12-02", "Stock"),
            rec(5, "savings", "200.50", "2026-12-02", "SHG Savings"),
        ]
        s = fe.compute_financial_summary(records)
        # 0.10 + 0.20 + 1250.75 = 1251.05 (exact!)
        self.assertEqual(s["totalIncomeDecimal"], "1251.05")
        self.assertEqual(s["totalExpensesDecimal"], "749.25")
        # Savings must NEVER be counted as business expense!
        self.assertEqual(s["totalSavingsDecimal"], "200.50")
        self.assertEqual(s["netProfitOrLossDecimal"], "501.80")
        # Margin = 501.80 / 1251.05 * 100 = 40.11030734... -> 40.11%
        self.assertEqual(s["profitMarginDecimal"], "40.11")

    def test_case_12_missing_business_days_and_savings_excluded(self) -> None:
        # Huge gaps between dates (Feb 1, Feb 10, Feb 25) + savings-only day (Feb 15)
        records = [
            rec(1, "income", "1000", "2026-02-01", "Sales"),
            rec(2, "expense", "400", "2026-02-01", "Stock"),
            rec(3, "savings", "300", "2026-02-15", "Emergency Reserve"),
            rec(4, "income", "2000", "2026-02-10", "Sales"),
            rec(5, "expense", "600", "2026-02-10", "Stock"),
            rec(6, "income", "3000", "2026-02-25", "Sales"),
            rec(7, "expense", "1000", "2026-02-25", "Stock"),
        ]
        # 30 requested working days must be capped to 28 calendar days in Feb 2026!
        s = fe.compute_financial_summary(records, expected_working_days=30, target_month="2026-02")
        self.assertEqual(s["recordedBusinessDays"], 3)
        self.assertEqual(s["avgDailyRevenueDecimal"], "2000.00")
        self.assertEqual(s["avgDailyExpensesDecimal"], "666.67")
        pred = s["prediction"]
        self.assertEqual(pred["daysInMonth"], 28)
        self.assertEqual(pred["expectedWorkingDays"], 28)
        self.assertEqual(pred["remainingWorkingDays"], 25)
        # 2000 * 28 = 56000.00; (2000/3)*28 = 18666.67; profit = 37333.33
        self.assertEqual(pred["predictedMonthlyRevenueDecimal"], "56000.00")
        self.assertEqual(pred["predictedMonthlyExpensesDecimal"], "18666.67")
        self.assertEqual(pred["predictedMonthlyProfitDecimal"], "37333.33")

    def test_extra_invalid_dates_and_precision(self) -> None:
        with self.assertRaises(ValueError):
            fe.validate_record_date("2026-02-30")
        with self.assertRaises(ValueError):
            fe.parse_decimal_amount("10.123")
        with self.assertRaises(ValueError):
            fe.parse_decimal_amount("NaN")

    def test_cli_stdin_stdout_protocol(self) -> None:
        script = Path(__file__).resolve().parent / "financial_engine.py"
        payload = {
            "mode": "summary",
            "expectedWorkingDays": 26,
            "targetMonth": "2026-12",
            "records": [
                rec(1, "income", "2000", "2026-12-01", "Sales"),
                rec(2, "expense", "1200", "2026-12-01", "Stock"),
                rec(3, "income", "2500", "2026-12-02", "Sales"),
                rec(4, "expense", "1500", "2026-12-02", "Stock"),
                rec(5, "income", "1800", "2026-12-03", "Sales"),
                rec(6, "expense", "1300", "2026-12-03", "Stock"),
            ],
        }
        proc = subprocess.run(
            [sys.executable, str(script)],
            input=json.dumps(payload),
            text=True,
            capture_output=True,
            check=True,
        )
        out = json.loads(proc.stdout)
        self.assertEqual(out["calculationEngine"], "python-decimal-v1")
        self.assertEqual(out["profitMarginDecimal"], "36.51")
        self.assertEqual(out["avgDailyExpensesDecimal"], "1333.33")


if __name__ == "__main__":
    unittest.main(verbosity=2)
