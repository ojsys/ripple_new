from datetime import timedelta
from decimal import Decimal
from unittest import mock

from django.test import TestCase
from django.utils import timezone

from apps.funding.models import FounderWithdrawalRequest
from apps.projects.models import Project
from apps.srt import services
from apps.srt.models import TokenPurchase, TokenPurchaseIntent

from .tests import make_user

D = Decimal
VERIFY = "apps.srt.paystack_utils.verify_transaction"


class StaffBase(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.staff = make_user("staffer", is_staff=True)
        cls.founder = make_user("staff-founder")
        cls.partner = make_user("staff-partner", user_type="partner")
        cls.project = Project.objects.create(
            title="Clinic",
            slug="clinic",
            creator=cls.founder,
            status="approved",
            listing_type="project",
            funding_goal=1000,
            description="<p>x</p>",
            image="project_images/x.jpg",
            deadline=timezone.now() + timedelta(days=30),
        )

    def setUp(self):
        self.client.force_login(self.staff)

    def intent(self, ref="SRT-TEST1"):
        account = services.get_account(self.partner)
        return TokenPurchaseIntent.objects.create(
            partner=self.partner,
            account=account,
            tokens=D("10"),
            amount_ngn=D("20000"),
            amount_usd=D("12.50"),
            paystack_reference=ref,
        )


class AccessTests(StaffBase):
    URLS = [
        "/api/v1/staff/analytics/",
        "/api/v1/staff/srt-analytics/",
        "/api/v1/staff/token-purchases/",
        "/api/v1/staff/founder-withdrawals/",
    ]

    def test_non_staff_are_refused(self):
        self.client.force_login(self.founder)
        for url in self.URLS:
            self.assertEqual(self.client.get(url).status_code, 403, url)
        self.assertEqual(
            self.client.post("/api/v1/staff/token-purchases/clean-up/").status_code, 403
        )

    def test_staff_get_every_page(self):
        for url in self.URLS:
            self.assertEqual(self.client.get(url).status_code, 200, url)

    def test_spa_pages_are_staff_only(self):
        pages = [
            "/core/superadmin/",
            "/core/superadmin/srt/",
            "/srt/staff/pending-purchases/",
            "/funding/withdrawals/staff/",
        ]
        for url in pages:
            r = self.client.get(url)
            self.assertEqual(r.status_code, 200, url)
            self.assertContains(r, 'id="root"')
        self.client.force_login(self.founder)
        for url in pages:
            self.assertRedirects(
                self.client.get(url),
                "/accounts/dashboard/",
                fetch_redirect_response=False,
            )
        self.client.logout()
        self.assertTrue(
            self.client.get(pages[0])["Location"].startswith("/accounts/login/")
        )


class AnalyticsTests(StaffBase):
    def test_srt_revenue_counts_successful_purchases(self):
        # Purchases are stored as 'successful'; the page used to filter on 'completed' and always showed 0.
        account = services.get_account(self.partner)
        TokenPurchase.objects.create(
            partner=self.partner,
            account=account,
            tokens=D("10"),
            amount_ngn=D("20000"),
            amount_usd=D("12.50"),
            status="successful",
            paystack_reference="SRT-PAID",
        )
        data = self.client.get("/api/v1/staff/analytics/").json()
        self.assertEqual(D(str(data["srt_total_revenue_usd"])), D("12.50"))
        self.assertEqual(D(str(data["srt_total_tokens_purchased"])), D("10"))

    def test_registration_range_filter(self):
        data = self.client.get(
            "/api/v1/staff/analytics/?reg_from=2020-01-01&reg_to=2020-01-31"
        ).json()
        self.assertEqual(data["reg_filtered_count"], 0)
        self.assertEqual(data["reg_from"], "2020-01-01")
        self.assertGreaterEqual(
            self.client.get("/api/v1/staff/analytics/").json()["reg_filtered_count"], 3
        )

    def test_srt_page_counts_unconfirmed_checkouts(self):
        self.intent()
        self.assertEqual(
            self.client.get("/api/v1/staff/srt-analytics/").json()[
                "unconfirmed_intents"
            ],
            1,
        )


class TokenPurchaseTests(StaffBase):
    def test_confirm_credits_only_when_paystack_says_paid(self):
        intent = self.intent()
        with mock.patch(VERIFY, return_value=("abandoned", None)):
            r = self.client.post(f"/api/v1/staff/token-purchases/{intent.pk}/confirm/")
        self.assertEqual(r.status_code, 400)
        self.assertEqual(services.get_account(self.partner).token_balance, 0)
        with (
            mock.patch(VERIFY, return_value=("success", None)),
            mock.patch("apps.srt.views.send_token_purchase_confirmation_to_user"),
            mock.patch("apps.srt.views.send_token_purchase_notification_to_admin"),
        ):
            r = self.client.post(f"/api/v1/staff/token-purchases/{intent.pk}/confirm/")
        self.assertEqual(r.json()["level"], "success")
        self.assertEqual(services.get_account(self.partner).token_balance, D("10"))
        self.assertFalse(TokenPurchaseIntent.objects.exists())
        # A second click (or a stale tab) is harmless.
        r = self.client.post(f"/api/v1/staff/token-purchases/{intent.pk}/confirm/")
        self.assertEqual(r.json()["level"], "info")

    def test_paystack_unreachable_changes_nothing(self):
        intent = self.intent()
        with mock.patch(VERIFY, return_value=(None, "timeout")):
            r = self.client.post(f"/api/v1/staff/token-purchases/{intent.pk}/confirm/")
        self.assertEqual(r.status_code, 400)
        self.assertTrue(TokenPurchaseIntent.objects.filter(pk=intent.pk).exists())

    def test_clean_up_deletes_only_confirmed_failures(self):
        self.intent("SRT-FAIL"), self.intent("SRT-WAIT"), self.intent("SRT-DOWN")
        answers = {
            "SRT-FAIL": ("failed", None),
            "SRT-WAIT": ("ongoing", None),
            "SRT-DOWN": (None, "timeout"),
        }
        with mock.patch(VERIFY, side_effect=lambda ref: answers[ref]):
            r = self.client.post("/api/v1/staff/token-purchases/clean-up/").json()
        self.assertEqual((r["deleted"], r["credited"], r["skipped"]), (1, 0, 2))
        self.assertEqual(
            set(
                TokenPurchaseIntent.objects.values_list("paystack_reference", flat=True)
            ),
            {"SRT-WAIT", "SRT-DOWN"},
        )

    def test_list(self):
        self.intent()
        data = self.client.get("/api/v1/staff/token-purchases/").json()
        self.assertEqual(data["count"], 1)
        self.assertEqual(data["results"][0]["reference"], "SRT-TEST1")


class PayoutTests(StaffBase):
    def withdrawal(self, status):
        return FounderWithdrawalRequest.objects.create(
            project=self.project,
            founder=self.founder,
            amount_usd=D("100"),
            status=status,
            bank_name="GTBank",
            account_number="0123456789",
            account_name="Ada Founder",
        )

    def test_lists_everything_in_flight(self):
        for s in ("pending", "approved", "processing", "completed", "rejected"):
            self.withdrawal(s)
        data = self.client.get("/api/v1/staff/founder-withdrawals/").json()
        self.assertEqual(data["counts"], {"pending": 1, "approved": 1, "processing": 1})
        self.assertEqual(len(data["in_flight"]), 3)
        self.assertEqual(len(data["recently_completed"]), 1)
        self.assertNotIn("0123456789", str(data))  # account numbers stay in admin

    @mock.patch(
        "apps.api.staff_views.sync_withdrawal_status",
        return_value=("pending", "Still with the bank."),
    )
    def test_sync_one(self, sync):
        w = self.withdrawal("processing")
        r = self.client.post(
            "/api/v1/staff/founder-withdrawals/sync/",
            {"reference": w.reference},
            content_type="application/json",
        )
        self.assertEqual(r.json()["outcome"], "pending")
        sync.assert_called_once()

    @mock.patch("apps.api.staff_views.sync_processing_withdrawals")
    def test_sync_all(self, sync_all):
        sync_all.return_value = {
            "checked": 2,
            "completed": 1,
            "failed": 1,
            "pending": 0,
            "error": 0,
            "results": [
                {"reference": "FWR-A", "outcome": "completed", "message": "ok"},
                {
                    "reference": "FWR-B",
                    "outcome": "failed",
                    "message": "Reversed by bank",
                },
            ],
        }
        r = self.client.post(
            "/api/v1/staff/founder-withdrawals/sync/",
            {},
            content_type="application/json",
        ).json()
        self.assertEqual(r["checked"], 2)
        self.assertEqual([p["reference"] for p in r["problems"]], ["FWR-B"])
