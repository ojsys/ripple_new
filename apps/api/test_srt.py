from datetime import timedelta
from decimal import Decimal
from unittest import mock

from django.test import TestCase
from django.urls import resolve
from django.utils import timezone

from apps.projects.models import Project
from apps.srt import services
from apps.srt.models import TokenPurchaseIntent, TokenWithdrawal, VentureInvestment

from .tests import make_user

D = Decimal


class SrtBase(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.founder = make_user("srt-founder")
        cls.partner = make_user("partner", user_type="partner")
        cls.donor = make_user("srt-donor", user_type="donor")
        cls.venture = Project.objects.create(
            title="Solar Grid",
            slug="solar-grid",
            creator=cls.founder,
            status="approved",
            listing_type="venture",
            financing_type="debt",
            funding_goal=5000,
            description="<p>x</p>",
            image="project_images/x.jpg",
            deadline=timezone.now() + timedelta(days=30),
            minimum_investment=10,
            expected_return_rate=12,
            investment_duration_months=12,
        )

    def setUp(self):
        self.account = services.get_account(self.partner)
        self.account.add_tokens(500, reference="SEED-1")
        self.client.force_login(self.partner)

    def reload(self):
        self.account.refresh_from_db()
        return self.account


class AccountingTests(SrtBase):
    """Investing locks tokens without removing them, so getting them back must not re-add the principal."""

    def test_invest_locks_without_reducing_balance(self):
        services.invest(user=self.partner, project=self.venture, amount=D("100"))
        a = self.reload()
        self.assertEqual(
            (a.token_balance, a.locked_tokens, a.available_tokens),
            (D("500"), D("100"), D("400")),
        )
        self.venture.refresh_from_db()
        self.assertEqual(self.venture.srt_amount_raised, D("100"))

    def test_full_early_withdrawal_only_costs_the_penalty(self):
        inv = services.invest(user=self.partner, project=self.venture, amount=D("100"))
        q = services.withdraw_early(investment=inv, reason="Personal")
        a = self.reload()
        # Before the fix the balance went to 590 (tokens minted out of nothing).
        self.assertEqual((a.token_balance, a.locked_tokens), (D("490"), D("0")))
        self.assertEqual(q["returned"], D("90"))
        inv.refresh_from_db()
        self.assertEqual(inv.status, "withdrawn")
        self.venture.refresh_from_db()
        self.assertEqual(self.venture.srt_amount_raised, D("0"))

    def test_partial_early_withdrawal(self):
        inv = services.invest(user=self.partner, project=self.venture, amount=D("100"))
        services.withdraw_early(investment=inv, amount=D("40"))
        a = self.reload()
        self.assertEqual((a.token_balance, a.locked_tokens), (D("496"), D("60")))
        inv.refresh_from_db()
        self.assertEqual((inv.status, inv.tokens_invested), ("active", D("60")))
        self.assertEqual(inv.expected_return, D("67.20"))
        self.venture.refresh_from_db()
        self.assertEqual(self.venture.srt_amount_raised, D("60"))

    def test_maturity_credits_only_the_profit(self):
        inv = services.invest(user=self.partner, project=self.venture, amount=D("100"))
        returned = services.mature(inv)
        a = self.reload()
        self.assertEqual(returned, D("112"))
        # Before the fix the balance went to 612.
        self.assertEqual(
            (a.token_balance, a.locked_tokens, a.total_tokens_earned),
            (D("512"), D("0"), D("12")),
        )
        self.assertIsNone(services.mature(inv), "settling twice must be a no-op")

    def test_maturity_command(self):
        from django.core.management import call_command

        inv = services.invest(user=self.partner, project=self.venture, amount=D("100"))
        VentureInvestment.objects.filter(pk=inv.pk).update(
            maturity_date=timezone.now().date()
        )
        call_command("process_matured_investments", stdout=mock.MagicMock())
        self.assertEqual(self.reload().token_balance, D("512"))

    def test_cannot_withdraw_inactive_investment(self):
        inv = services.invest(user=self.partner, project=self.venture, amount=D("100"))
        services.withdraw_early(investment=inv)
        with self.assertRaises(services.SRTError):
            services.withdraw_early(investment=inv)
        self.assertEqual(self.reload().token_balance, D("490"))

    def test_pending_cash_out_reserves_tokens(self):
        TokenWithdrawal.objects.create(
            partner=self.partner,
            account=self.account,
            tokens=D("450"),
            bank_name="gtbank",
            account_number="0123456789",
            account_name="P",
        )
        with self.assertRaisesMessage(services.SRTError, "50.00 SRT available"):
            services.invest(user=self.partner, project=self.venture, amount=D("100"))


class PartnerApiTests(SrtBase):
    def test_non_partner_is_refused_and_can_join(self):
        self.client.force_login(self.donor)
        self.assertEqual(self.client.get("/api/v1/srt/overview/").status_code, 403)
        self.assertEqual(
            self.client.post(
                "/api/v1/srt/join/", {}, content_type="application/json"
            ).status_code,
            400,
        )
        r = self.client.post(
            "/api/v1/srt/join/", {"agree_terms": True}, content_type="application/json"
        )
        self.assertEqual(r.json()["redirect"], "/srt/")
        self.donor.refresh_from_db()
        self.assertTrue(self.donor.is_srt_partner)
        self.assertTrue(hasattr(self.donor, "partner_profile"))
        self.assertEqual(self.client.get("/api/v1/srt/overview/").status_code, 200)

    def test_overview(self):
        services.invest(user=self.partner, project=self.venture, amount=D("100"))
        data = self.client.get("/api/v1/srt/overview/").json()
        self.assertEqual(D(str(data["account"]["available"])), D("400"))
        self.assertEqual(data["stats"]["active"], 1)
        self.assertEqual(data["investments"][0]["target"]["slug"], "solar-grid")

    def test_invest_endpoint(self):
        url = f"/api/v1/srt/ventures/{self.venture.id}/invest/"
        self.assertIsNone(self.client.get(url).json()["blocked"])
        for amount, msg in [("5", "Minimum"), ("600", "Not enough"), ("abc", "Enter")]:
            r = self.client.post(
                url, {"amount": amount}, content_type="application/json"
            )
            self.assertEqual(r.status_code, 400, amount)
            self.assertIn(msg, r.json()["errors"]["amount"][0])
        r = self.client.post(url, {"amount": "100"}, content_type="application/json")
        self.assertEqual(r.status_code, 201)
        inv = VentureInvestment.objects.get(reference=r.json()["reference"])
        self.assertEqual(inv.tokens_invested, D("100"))

    def test_withdraw_investment_endpoint(self):
        inv = services.invest(user=self.partner, project=self.venture, amount=D("100"))
        url = f"/api/v1/srt/investments/{inv.reference}/withdraw/"
        r = self.client.post(
            url, {"reason": "personal"}, content_type="application/json"
        )
        self.assertEqual(set(r.json()["errors"]), {"confirm"})
        r = self.client.post(
            url,
            {"reason": "personal", "confirm": True, "amount": "30"},
            content_type="application/json",
        )
        self.assertEqual(r.status_code, 200)
        self.assertEqual(self.reload().token_balance, D("497"))
        other = make_user("p2", user_type="partner")
        self.client.force_login(other)
        self.assertEqual(
            self.client.get(f"/api/v1/srt/investments/{inv.reference}/").status_code,
            404,
        )

    @mock.patch("apps.srt.email_utils.send_withdrawal_request_to_admin")
    @mock.patch("apps.srt.email_utils.send_withdrawal_request_to_user")
    def test_cash_out_flow(self, *_):
        body = {
            "tokens": "150",
            "bank_name": "gtbank",
            "account_number": "0123456789",
            "account_name": "Ada P",
        }
        r = self.client.post(
            "/api/v1/srt/withdraw/", body, content_type="application/json"
        )
        self.assertEqual(r.status_code, 201)
        ref = r.json()["reference"]
        w = TokenWithdrawal.objects.get(reference=ref)
        self.assertEqual((w.fee, w.amount_ngn), (D("12000"), D("288000")))
        # Only one open request at a time.
        self.assertEqual(
            self.client.post(
                "/api/v1/srt/withdraw/", body, content_type="application/json"
            ).status_code,
            409,
        )
        detail = self.client.get(f"/api/v1/srt/withdrawals/{ref}/").json()
        self.assertEqual(detail["account_number"], "••••••6789")
        self.assertTrue(detail["can_cancel"])
        self.assertEqual(
            self.client.post(f"/api/v1/srt/withdrawals/{ref}/cancel/").status_code, 200
        )
        self.assertEqual(
            self.client.post(f"/api/v1/srt/withdrawals/{ref}/cancel/").status_code, 409
        )
        # Tokens were never deducted (that happens on staff approval).
        self.assertEqual(self.reload().token_balance, D("500"))

    def test_cash_out_validation(self):
        r = self.client.post(
            "/api/v1/srt/withdraw/",
            {
                "tokens": "50",
                "bank_name": "gtbank",
                "account_number": "12",
                "account_name": "x",
            },
            content_type="application/json",
        )
        self.assertEqual(set(r.json()["errors"]), {"tokens", "account_number"})

    @mock.patch(
        "apps.srt.services.initialize_transaction",
        return_value={"authorization_url": "https://checkout.example/x"},
    )
    def test_buy_tokens(self, init):
        data = self.client.get("/api/v1/srt/buy/?tokens=10").json()
        self.assertEqual(data["allowance"]["remaining"], 200)
        self.assertEqual(D(str(data["quote"]["amount_ngn"])), D("20000"))
        self.assertGreater(D(str(data["quote"]["total_ngn"])), D("20000"))

        self.assertEqual(
            self.client.post(
                "/api/v1/srt/buy/", {"tokens": 201}, content_type="application/json"
            ).status_code,
            400,
        )
        r = self.client.post(
            "/api/v1/srt/buy/", {"tokens": 10}, content_type="application/json"
        )
        self.assertEqual(r.json()["authorization_url"], "https://checkout.example/x")
        intent = TokenPurchaseIntent.objects.get(partner=self.partner)
        self.assertEqual(intent.tokens, D("10"))
        self.assertEqual(
            init.call_args.kwargs["callback_url"],
            "http://testserver/srt/token-purchase-callback/",
        )
        # No tokens until Paystack confirms.
        self.assertEqual(self.reload().token_balance, D("500"))

    def test_transactions_and_ventures(self):
        services.invest(user=self.partner, project=self.venture, amount=D("20"))
        tx = self.client.get("/api/v1/srt/transactions/?type=investment").json()
        self.assertEqual(tx["count"], 1)
        v = self.client.get("/api/v1/srt/ventures/?q=solar").json()
        self.assertEqual(v["results"][0]["srt"]["annual_rate"], 12)
        self.assertTrue(v["results"][0]["invested"])


class SrtRoutingTests(SrtBase):
    def test_pages_are_gated_for_non_partners(self):
        self.client.force_login(self.donor)
        r = self.client.get("/srt/investments/")
        self.assertRedirects(r, "/srt/become-partner/", fetch_redirect_response=False)
        self.client.logout()
        self.assertEqual(self.client.get("/srt/").status_code, 302)
        self.assertEqual(self.client.get("/srt/become-partner/").status_code, 200)

    def test_spa_and_legacy_split(self):
        self.assertEqual(resolve("/srt/withdraw/").url_name, "withdraw_tokens")
        self.assertEqual(
            resolve("/srt/token-purchase-callback/").func.__name__,
            "token_purchase_callback",
        )
        self.assertEqual(resolve("/srt/ventures/").url_name, "venture_list")
        with self.settings(VITE_DEV_SERVER="http://localhost:5173"):
            self.assertContains(
                self.client.get(f"/srt/projects/{self.venture.id}/invest/"),
                "Invest SRT in Solar Grid",
            )

    def test_old_cached_form_post_is_sent_back_not_processed(self):
        url = f"/srt/projects/{self.venture.id}/invest/"
        r = self.client.post(url, {"amount": "25"})
        self.assertRedirects(r, url, fetch_redirect_response=False)
        self.assertEqual(self.reload().locked_tokens, D("0"))
