"""Local guard checks: no database calls or real company changes."""
import unittest
from datetime import datetime
from zoneinfo import ZoneInfo

from pilot_seed import PILOT_MARKER, PILOT_NAME, month_date, validate_target


class PilotSafetyTests(unittest.TestCase):
    def test_real_company_rejected(self):
        with self.assertRaises(ValueError):
            validate_target({"name": "Gerçek Şirket"}, {"invoice_footer": PILOT_MARKER})

    def test_unmarked_company_rejected(self):
        with self.assertRaises(ValueError):
            validate_target({"name": PILOT_NAME}, {"invoice_footer": ""})

    def test_demo_accepted(self):
        validate_target({"name": PILOT_NAME}, {"invoice_footer": PILOT_MARKER})

    def test_turkish_dates_cross_year_without_time_shift(self):
        now = datetime(2026, 1, 31, tzinfo=ZoneInfo("Europe/Istanbul"))
        self.assertEqual(month_date(now, 1), "2025-12-05T11:20:00+03:00")


if __name__ == "__main__":
    unittest.main()