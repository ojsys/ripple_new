from datetime import timedelta
from decimal import Decimal
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from django.utils import timezone

from apps.funding.fees import gross_up_ngn
from apps.funding.models import Investment, InvestmentTerm
from apps.projects.models import Donation, PaymentAttempt, Project, Reward

User = get_user_model()


def make_user(username, user_type="donor"):
    return User.objects.create_user(
        username=username,
        email=f"{username}@example.com",
        password="Pass-word-2026",
        user_type=user_type,
        phone_number="0800",
        profile_completed=True,
    )


def paystack_ok(url="https://checkout.paystack.com/xyz"):
    m = mock.Mock(status_code=200, text="{}")
    m.json.return_value = {
        "status": True,
        "data": {"authorization_url": url, "access_code": "a", "reference": "r"},
    }
    return m


@override_settings(PAYSTACK_SECRET_KEY="sk_test_dummy")
class BackerTestBase(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.founder = make_user("founder", "founder")
        cls.donor = make_user("donor")
        cls.investor = make_user("investor", "investor")
        common = dict(
            creator=cls.founder,
            funding_goal=10000,
            description="x",
            image="p.jpg",
            deadline=timezone.now() + timedelta(days=30),
            status="approved",
        )
        cls.project = Project.objects.create(
            title="School Solar", slug="school-solar", **common
        )
        cls.reward = Reward.objects.create(
            project=cls.project, title="Thank-you card", description="A card", amount=25
        )
        cls.venture = Project.objects.create(
            title="AgriCo",
            slug="agrico",
            listing_type="venture",
            financing_type="equity",
            valuation=500000,
            **common,
        )
        cls.term = InvestmentTerm.objects.create(
            project=cls.venture,
            equity_offered=10,
            minimum_investment=100,
            maximum_investment=5000,
            valuation=500000,
            deadline=timezone.now() + timedelta(days=30),
        )


class QuoteTests(BackerTestBase):
    def test_quote_matches_fee_module(self):
        self.client.force_login(self.donor)
        q = self.client.get("/api/v1/payments/quote/?amount=50").json()
        self.assertEqual(q["amount_ngn"], 80000)
        self.assertEqual(q["total_ngn"], int(gross_up_ngn(Decimal(80000))))
        self.assertEqual(q["fee_ngn"], q["total_ngn"] - 80000)
        self.assertEqual(
            self.client.get("/api/v1/payments/quote/?amount=0").status_code, 400
        )
        self.assertEqual(
            self.client.get("/api/v1/payments/quote/?amount=abc").status_code, 400
        )


class CheckoutTests(BackerTestBase):
    def test_requires_login(self):
        self.assertEqual(
            self.client.get(
                f"/api/v1/projects/{self.project.id}/checkout/"
            ).status_code,
            403,
        )
        page = self.client.get(f"/projects/{self.project.id}/pledge/")
        self.assertRedirects(
            page,
            f"/accounts/login/?next=/projects/{self.project.id}/pledge/",
            fetch_redirect_response=False,
        )

    def test_donation_checkout(self):
        self.client.force_login(self.donor)
        data = self.client.get(f"/api/v1/projects/{self.project.id}/checkout/").json()
        self.assertEqual(data["mode"], "donate")
        self.assertIsNone(data["blocked"])
        self.assertEqual([r["title"] for r in data["rewards"]], ["Thank-you card"])

    def test_investment_checkout(self):
        self.client.force_login(self.investor)
        data = self.client.get(f"/api/v1/projects/{self.venture.id}/checkout/").json()
        self.assertEqual(data["mode"], "invest")
        self.assertEqual(data["terms"][0]["minimum_investment"], 100)

    def test_ended_project_is_blocked(self):
        Project.objects.filter(pk=self.project.pk).update(
            deadline=timezone.now() - timedelta(days=1)
        )
        self.client.force_login(self.donor)
        data = self.client.get(f"/api/v1/projects/{self.project.id}/checkout/").json()
        self.assertEqual(data["blocked"], "This project has ended.")


class DonateTests(BackerTestBase):
    def setUp(self):
        self.client.force_login(self.donor)

    @mock.patch("apps.payments.paystack.requests.post")
    def test_donation_starts_paystack_checkout_with_grossed_up_amount(self, post):
        post.return_value = paystack_ok()
        r = self.client.post(
            f"/api/v1/projects/{self.project.id}/donate/",
            {
                "amount": "30",
                "reward": self.reward.id,
                "message": "Go!",
                "is_anonymous": True,
            },
            content_type="application/json",
        )
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(
            r.json()["authorization_url"], "https://checkout.paystack.com/xyz"
        )

        attempt = PaymentAttempt.objects.get()
        self.assertEqual(attempt.amount, 30)
        self.assertEqual(attempt.amount_ngn, 48000)
        self.assertEqual(attempt.reward, self.reward)
        self.assertTrue(attempt.is_anonymous)
        sent = post.call_args.kwargs["json"]
        self.assertEqual(sent["amount"], int(gross_up_ngn(Decimal(48000))) * 100)
        self.assertEqual(sent["reference"], attempt.paystack_reference)
        self.assertTrue(sent["callback_url"].endswith("/donation/callback/"))
        self.assertFalse(
            Donation.objects.exists(),
            "a Donation is only created once the callback verifies payment",
        )

    def test_amount_validation(self):
        url = f"/api/v1/projects/{self.project.id}/donate/"
        self.assertIn(
            "amount",
            self.client.post(
                url, {"amount": "0"}, content_type="application/json"
            ).json()["errors"],
        )
        below_reward = self.client.post(
            url,
            {"amount": "10", "reward": self.reward.id},
            content_type="application/json",
        )
        self.assertIn("at least $25", below_reward.json()["errors"]["amount"][0])
        self.assertFalse(PaymentAttempt.objects.exists())

    @mock.patch("apps.payments.paystack.requests.post")
    def test_paystack_failure_marks_attempt_failed(self, post):
        post.return_value = mock.Mock(status_code=400, text="x")
        post.return_value.json.return_value = {"status": False, "message": "Bad email"}
        r = self.client.post(
            f"/api/v1/projects/{self.project.id}/donate/",
            {"amount": "30"},
            content_type="application/json",
        )
        self.assertEqual(r.status_code, 502)
        self.assertIn("Bad email", r.json()["detail"])
        self.assertEqual(PaymentAttempt.objects.get().status, "failed")

    def test_cannot_donate_to_venture(self):
        r = self.client.post(
            f"/api/v1/projects/{self.venture.id}/donate/",
            {"amount": "30"},
            content_type="application/json",
        )
        self.assertEqual(r.status_code, 409)


class InvestTests(BackerTestBase):
    def setUp(self):
        self.client.force_login(self.investor)
        self.url = f"/api/v1/projects/{self.venture.id}/invest/"

    @mock.patch("apps.payments.paystack.requests.post")
    def test_investment_awaits_payment(self, post):
        post.return_value = paystack_ok()
        r = self.client.post(
            self.url,
            {"amount": "200", "terms": self.term.id},
            content_type="application/json",
        )
        self.assertEqual(r.status_code, 200, r.content)
        inv = Investment.objects.get()
        self.assertEqual(
            (inv.status, inv.payment_status, inv.amount_ngn),
            ("pending_payment", "unpaid", 320000),
        )
        self.assertEqual(
            post.call_args.kwargs["json"]["reference"], inv.paystack_reference
        )
        self.venture.refresh_from_db()
        self.assertEqual(
            self.venture.total_investment_raised,
            0,
            "unpaid investments must not count toward funding",
        )

    def test_term_limits(self):
        low = self.client.post(
            self.url,
            {"amount": "50", "terms": self.term.id},
            content_type="application/json",
        )
        self.assertIn("at least $100", low.json()["errors"]["amount"][0])
        high = self.client.post(
            self.url,
            {"amount": "9000", "terms": self.term.id},
            content_type="application/json",
        )
        self.assertIn("at most $5,000", high.json()["errors"]["amount"][0])

    def test_founder_cannot_invest_in_own_venture(self):
        self.client.force_login(self.founder)
        checkout = self.client.get(
            f"/api/v1/projects/{self.venture.id}/checkout/"
        ).json()
        self.assertEqual(checkout["blocked"], "You can't invest in your own venture.")
        self.assertEqual(
            self.client.post(
                self.url, {"amount": "200"}, content_type="application/json"
            ).status_code,
            409,
        )


class HistoryTests(BackerTestBase):
    def test_my_donations_only_mine_and_completed(self):
        Donation.objects.create(
            project=self.project,
            donor=self.donor,
            amount=40,
            status="completed",
            paystack_reference="a",
        )
        Donation.objects.create(
            project=self.project,
            donor=self.donor,
            amount=99,
            status="pending",
            paystack_reference="b",
        )
        Donation.objects.create(
            project=self.project,
            donor=self.investor,
            amount=10,
            status="completed",
            paystack_reference="c",
        )
        self.client.force_login(self.donor)
        data = self.client.get("/api/v1/me/donations/").json()
        self.assertEqual([d["amount"] for d in data["results"]], [40])
        self.assertEqual(data["total_usd"], 40)

    def test_my_investments_hide_unpaid(self):
        Investment.objects.create(
            project=self.venture,
            investor=self.investor,
            amount=100,
            status="pending_payment",
            payment_status="unpaid",
        )
        Investment.objects.create(
            project=self.venture,
            investor=self.investor,
            amount=300,
            status="pending_approval",
            payment_status="paid",
        )
        self.client.force_login(self.investor)
        data = self.client.get("/api/v1/me/investments/").json()
        self.assertEqual([i["amount"] for i in data["results"]], [300])
        self.assertEqual(data["summary"]["pending"], 1)
        self.assertEqual(data["summary"]["total_invested_usd"], 300)

    @mock.patch("apps.payments.paystack.requests.post")
    def test_refund_only_rejected_and_only_own(self, post):
        post.return_value = mock.Mock(status_code=200, text="{}")
        post.return_value.json.return_value = {"status": True, "data": {}}
        inv = Investment.objects.create(
            project=self.venture,
            investor=self.investor,
            amount=300,
            amount_ngn=480000,
            status="pending_approval",
            payment_status="paid",
            paystack_reference="INV-1",
        )
        self.client.force_login(self.donor)
        self.assertEqual(
            self.client.post(f"/api/v1/me/investments/{inv.id}/refund/").status_code,
            404,
        )

        self.client.force_login(self.investor)
        self.assertEqual(
            self.client.post(f"/api/v1/me/investments/{inv.id}/refund/").status_code,
            409,
        )
        post.assert_not_called()

        Investment.objects.filter(pk=inv.pk).update(status="rejected")
        r = self.client.post(f"/api/v1/me/investments/{inv.id}/refund/")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(
            post.call_args.kwargs["json"], {"transaction": "INV-1", "amount": 48000000}
        )
        inv.refresh_from_db()
        self.assertEqual(inv.status, "refund_requested")


class EndToEndTests(BackerTestBase):
    @mock.patch("apps.projects.views.requests.get")
    @mock.patch("apps.payments.paystack.requests.post")
    def test_donation_round_trip_through_legacy_callback(self, post, verify):
        post.return_value = paystack_ok()
        self.client.force_login(self.donor)
        self.client.post(
            f"/api/v1/projects/{self.project.id}/donate/",
            {"amount": "30"},
            content_type="application/json",
        )
        ref = PaymentAttempt.objects.get().paystack_reference

        verify.return_value = mock.Mock(status_code=200)
        verify.return_value.json.return_value = {
            "status": True,
            "data": {"status": "success"},
        }
        r = self.client.get(f"/donation/callback/?reference={ref}")
        self.assertRedirects(
            r, "/projects/school-solar/", fetch_redirect_response=False
        )

        donation = Donation.objects.get()
        self.assertEqual(
            (donation.amount, donation.status, donation.donor),
            (30, "completed", self.donor),
        )
        # The flash message travels into the SPA shell's bootstrap and is shown as a toast.
        page = self.client.get("/projects/school-solar/")
        self.assertContains(page, "Thank you for your donation!")
        self.assertEqual(
            self.client.get("/api/v1/me/donations/").json()["total_usd"], 30
        )
