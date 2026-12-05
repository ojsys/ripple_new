import json
import shutil
import tempfile
from datetime import timedelta
from decimal import Decimal
from io import BytesIO
from unittest import mock

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from django.utils import timezone
from PIL import Image

from apps.funding.models import (
    FounderWithdrawalRequest,
    Investment,
    InvestorEscrowBalance,
)
from apps.projects.models import Category, Donation, FundingType, Project, Reward

User = get_user_model()


def make_user(username, user_type):
    return User.objects.create_user(
        username=username,
        email=f"{username}@example.com",
        password="Pass-word-2026",
        user_type=user_type,
        phone_number="0800",
        profile_completed=True,
    )


def png():
    buf = BytesIO()
    Image.new("RGB", (4, 4), "teal").save(buf, "PNG")
    return SimpleUploadedFile("cover.png", buf.getvalue(), content_type="image/png")


_MEDIA = tempfile.mkdtemp(prefix="ripple-test-media-")


@override_settings(MEDIA_ROOT=_MEDIA)
class FounderTestBase(TestCase):
    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(_MEDIA, ignore_errors=True)

    @classmethod
    def setUpTestData(cls):
        cls.founder = make_user("founder", "founder")
        cls.other_founder = make_user("other", "founder")
        cls.investor = make_user("investor", "investor")
        cls.donor = make_user("donor", "donor")
        cls.category = Category.objects.create(name="Energy")
        cls.funding_type = FundingType.objects.create(name="Donation", description="")
        common = dict(
            funding_goal=10000,
            description="<p>x</p>",
            image="p.jpg",
            deadline=timezone.now() + timedelta(days=30),
            status="approved",
        )
        cls.project = Project.objects.create(
            title="School Solar", creator=cls.founder, **common
        )
        cls.venture = Project.objects.create(
            title="AgriCo",
            creator=cls.founder,
            listing_type="venture",
            financing_type="equity",
            equity_offered=10,
            valuation=500000,
            **common,
        )

    def setUp(self):
        self.client.force_login(self.founder)

    def listing_payload(self, **overrides):
        data = {
            "listing_type": "project",
            "title": "Clean Water for Kano",
            "short_description": "Boreholes for 5 villages",
            "description": '<p>Story <script>alert(1)</script><a href="javascript:alert(1)">x</a></p>',
            "category": self.category.id,
            "funding_type": self.funding_type.id,
            "funding_goal": "5000",
            "deadline": (timezone.now() + timedelta(days=40)).strftime(
                "%Y-%m-%dT23:59"
            ),
            "location": "Kano",
            "srt_enabled": "false",
            "rewards": json.dumps(
                [{"title": "Thank-you", "description": "A note", "amount": "20"}]
            ),
        }
        data.update(overrides)
        return data


class AccessTests(FounderTestBase):
    def test_founder_endpoints_reject_other_roles(self):
        self.client.force_login(self.investor)
        for url in (
            "/api/v1/founder/listings/",
            "/api/v1/founder/withdrawals/",
            "/api/v1/founder/investments/pending/",
        ):
            self.assertEqual(self.client.get(url).status_code, 403, url)

    def test_founder_pages_redirect_other_roles_and_partners_skip_dashboard(self):
        self.client.force_login(self.investor)
        self.assertRedirects(
            self.client.get("/my-projects/"),
            "/accounts/dashboard/",
            fetch_redirect_response=False,
        )
        self.assertEqual(self.client.get("/accounts/dashboard/").status_code, 200)
        partner = make_user("partner", "partner")
        self.client.force_login(partner)
        self.assertRedirects(
            self.client.get("/accounts/dashboard/"),
            "/srt/",
            fetch_redirect_response=False,
        )

    def test_cannot_touch_another_founders_listing(self):
        self.client.force_login(self.other_founder)
        url = f"/api/v1/founder/listings/{self.project.id}/"
        self.assertEqual(self.client.get(url).status_code, 404)
        self.assertEqual(self.client.delete(url).status_code, 404)
        self.assertEqual(
            self.client.post(
                f"{url}updates/",
                {"title": "x", "content": "y"},
                content_type="application/json",
            ).status_code,
            404,
        )

    def test_staff_withdrawal_page_is_not_taken_by_the_founder_route(self):
        from django.urls import resolve

        # The staff page is in the SPA too, but behind the staff guard, not the founder one.
        self.assertEqual(
            resolve("/funding/withdrawals/staff/").func.__name__, "spa_staff_only"
        )
        self.assertEqual(
            resolve("/funding/withdrawals/staff/sync/").func.__name__,
            "staff_sync_founder_withdrawals",
        )
        self.assertEqual(
            resolve("/funding/withdrawals/FWR-1/").func.__name__, "spa_founder_only"
        )


class ListingTests(FounderTestBase):
    def test_create_listing_with_rewards_and_sanitized_story(self):
        r = self.client.post(
            "/api/v1/founder/listings/new/", {**self.listing_payload(), "image": png()}
        )
        self.assertEqual(r.status_code, 201, r.content)
        p = Project.objects.get(id=r.json()["id"])
        self.assertEqual(
            (p.creator, p.status, p.listing_type), (self.founder, "pending", "project")
        )
        self.assertNotIn("script", p.description)
        self.assertNotIn("javascript:", p.description)
        self.assertEqual(list(p.rewards.values_list("title", flat=True)), ["Thank-you"])

    def test_create_requires_image_and_reports_reward_errors(self):
        r = self.client.post(
            "/api/v1/founder/listings/new/",
            self.listing_payload(
                rewards=json.dumps([{"title": "", "description": "x", "amount": "5"}])
            ),
        )
        self.assertEqual(r.status_code, 400)
        errors = r.json()["errors"]
        self.assertIn("image", errors)
        self.assertIn("title", errors["reward_items"][0])
        self.assertFalse(Project.objects.filter(title="Clean Water for Kano").exists())

    def test_venture_validation(self):
        r = self.client.post(
            "/api/v1/founder/listings/new/",
            {
                **self.listing_payload(listing_type="venture", financing_type="equity"),
                "image": png(),
            },
        )
        self.assertEqual(r.status_code, 400)
        self.assertEqual(
            set(r.json()["errors"]) >= {"company_name", "equity_offered", "valuation"},
            True,
        )

    def test_edit_keeps_image_and_syncs_rewards(self):
        keep = Reward.objects.create(
            project=self.project, title="Keep", description="k", amount=10
        )
        drop = Reward.objects.create(
            project=self.project, title="Drop", description="d", amount=50
        )
        donation = Donation.objects.create(
            project=self.project,
            donor=self.donor,
            amount=60,
            reward=drop,
            status="completed",
            paystack_reference="d1",
        )
        payload = self.listing_payload(
            title="School Solar 2",
            rewards=json.dumps(
                [
                    {
                        "id": keep.id,
                        "title": "Keep (renamed)",
                        "description": "k",
                        "amount": "12",
                    },
                    {"title": "New", "description": "n", "amount": "100"},
                ]
            ),
        )
        from django.test.client import BOUNDARY, MULTIPART_CONTENT, encode_multipart

        r = self.client.patch(
            f"/api/v1/founder/listings/{self.project.id}/",
            encode_multipart(BOUNDARY, payload),
            content_type=MULTIPART_CONTENT,
        )
        self.assertEqual(r.status_code, 200, r.content)
        self.project.refresh_from_db()
        self.assertEqual(
            (self.project.title, self.project.image.name, self.project.status),
            ("School Solar 2", "p.jpg", "approved"),
        )
        self.assertEqual(
            sorted(self.project.rewards.values_list("title", flat=True)),
            ["Keep (renamed)", "New"],
        )
        donation.refresh_from_db()
        self.assertIsNone(donation.reward, "removing a reward must keep the donation")

    def test_rewards_from_another_listing_are_refused(self):
        foreign = Reward.objects.create(
            project=self.venture, title="x", description="x", amount=1
        )
        from django.test.client import BOUNDARY, MULTIPART_CONTENT, encode_multipart

        payload = self.listing_payload(
            rewards=json.dumps(
                [
                    {
                        "id": foreign.id,
                        "title": "hijack",
                        "description": "x",
                        "amount": "1",
                    }
                ]
            )
        )
        r = self.client.patch(
            f"/api/v1/founder/listings/{self.project.id}/",
            encode_multipart(BOUNDARY, payload),
            content_type=MULTIPART_CONTENT,
        )
        self.assertEqual(r.status_code, 400)
        foreign.refresh_from_db()
        self.assertEqual(foreign.title, "x")

    def test_delete_blocked_once_money_moved(self):
        Donation.objects.create(
            project=self.project,
            donor=self.donor,
            amount=5,
            status="completed",
            paystack_reference="d2",
        )
        r = self.client.delete(f"/api/v1/founder/listings/{self.project.id}/")
        self.assertEqual(r.status_code, 409)
        self.assertTrue(Project.objects.filter(id=self.project.id).exists())
        # The legacy confirm page honours the same guard.
        legacy = self.client.post(f"/projects/{self.project.id}/delete/")
        self.assertEqual(legacy.status_code, 302)
        self.assertTrue(Project.objects.filter(id=self.project.id).exists())

    def test_type_is_locked_once_money_moved(self):
        Donation.objects.create(
            project=self.project,
            donor=self.donor,
            amount=5,
            status="completed",
            paystack_reference="d9",
        )
        from django.test.client import BOUNDARY, MULTIPART_CONTENT, encode_multipart

        payload = self.listing_payload(
            listing_type="venture",
            company_name="Co",
            financing_type="debt",
            interest_rate="5",
            repayment_period_months="12",
        )
        r = self.client.patch(
            f"/api/v1/founder/listings/{self.project.id}/",
            encode_multipart(BOUNDARY, payload),
            content_type=MULTIPART_CONTENT,
        )
        self.assertIn("listing_type", r.json()["errors"])
        self.project.refresh_from_db()
        self.assertEqual(self.project.listing_type, "project")

    def test_delete_empty_listing(self):
        empty = Project.objects.create(
            title="Draft",
            creator=self.founder,
            funding_goal=1,
            description="x",
            image="p.jpg",
            deadline=timezone.now() + timedelta(days=3),
        )
        self.assertEqual(
            self.client.delete(f"/api/v1/founder/listings/{empty.id}/").status_code, 200
        )
        self.assertFalse(Project.objects.filter(id=empty.id).exists())

    def test_long_titles_get_a_slug_that_fits(self):
        p = Project.objects.create(
            title="A" * 120,
            creator=self.founder,
            funding_goal=1,
            description="x",
            image="p.jpg",
            deadline=timezone.now() + timedelta(days=3),
        )
        q = Project.objects.create(
            title="A" * 120,
            creator=self.founder,
            funding_goal=1,
            description="x",
            image="p.jpg",
            deadline=timezone.now() + timedelta(days=3),
        )
        self.assertLessEqual(len(p.slug), 50)
        self.assertLessEqual(len(q.slug), 50)
        self.assertNotEqual(p.slug, q.slug)

    def test_post_update_is_sanitized(self):
        r = self.client.post(
            f"/api/v1/founder/listings/{self.project.id}/updates/",
            {"title": "Progress", "content": "<p>Done<img src=x onerror=alert(1)></p>"},
            content_type="application/json",
        )
        self.assertEqual(r.status_code, 201, r.content)
        update = self.project.updates.get()
        self.assertNotIn("onerror", update.content)

    def test_public_detail_sanitizes_legacy_html(self):
        Project.objects.filter(pk=self.project.pk).update(
            description="<p>Hi</p><script>alert(1)</script>"
        )
        data = self.client.get(f"/api/v1/projects/{self.project.slug}/").json()
        self.assertNotIn("<script", data["description"])


class InvestmentReviewTests(FounderTestBase):
    def make_investment(self):
        return Investment.objects.create(
            project=self.venture,
            investor=self.investor,
            amount=300,
            status="pending_approval",
            payment_status="paid",
            paystack_reference="i1",
        )

    def test_approve_counts_toward_raise(self):
        inv = self.make_investment()
        pending = self.client.get("/api/v1/founder/investments/pending/").json()[
            "results"
        ]
        self.assertEqual([p["id"] for p in pending], [inv.id])
        r = self.client.post(
            f"/api/v1/founder/investments/{inv.id}/review/",
            {"decision": "approve"},
            content_type="application/json",
        )
        self.assertEqual(r.status_code, 200)
        inv.refresh_from_db()
        self.venture.refresh_from_db()
        self.assertEqual(inv.status, "approved")
        self.assertEqual(self.venture.total_investment_raised, 300)
        again = self.client.post(
            f"/api/v1/founder/investments/{inv.id}/review/",
            {"decision": "reject"},
            content_type="application/json",
        )
        self.assertEqual(again.status_code, 409)

    def test_reject_credits_investor_escrow(self):
        inv = self.make_investment()
        self.client.post(
            f"/api/v1/founder/investments/{inv.id}/review/",
            {"decision": "reject"},
            content_type="application/json",
        )
        inv.refresh_from_db()
        self.assertEqual(inv.status, "rejected")
        self.assertEqual(
            InvestorEscrowBalance.objects.get(investor=self.investor).balance_usd, 300
        )

    def test_other_founder_cannot_review(self):
        inv = self.make_investment()
        self.client.force_login(self.other_founder)
        r = self.client.post(
            f"/api/v1/founder/investments/{inv.id}/review/",
            {"decision": "approve"},
            content_type="application/json",
        )
        self.assertEqual(r.status_code, 404)
        inv.refresh_from_db()
        self.assertEqual(inv.status, "pending_approval")


BANKS = [("058", "GTBank"), ("044", "Access Bank")]


@override_settings(PAYSTACK_SECRET_KEY="sk_test_dummy")
@mock.patch("apps.api.founder_views.fetch_banks", return_value=BANKS)
class WithdrawalTests(FounderTestBase):
    def setUp(self):
        super().setUp()
        Investment.objects.create(
            project=self.venture,
            investor=self.investor,
            amount=1000,
            amount_ngn=1600000,
            status="approved",
            payment_status="paid",
            paystack_reference="paid-1",
        )
        self.url = f"/api/v1/founder/withdrawals/new/{self.venture.id}/"

    def payload(self, **kw):
        return {
            "amount_usd": "500",
            "bank_code": "058",
            "account_number": "0123456789",
            "account_name": "Ada Founder",
            **kw,
        }

    def test_request_applies_fee_and_locks_balance(self, _banks):
        data = self.client.get(self.url).json()
        self.assertEqual(data["balance"]["available_usd"], 1000)
        self.assertEqual(data["banks"][0], {"code": "058", "name": "GTBank"})

        r = self.client.post(self.url, self.payload(), content_type="application/json")
        self.assertEqual(r.status_code, 201, r.content)
        w = FounderWithdrawalRequest.objects.get(reference=r.json()["reference"])
        self.assertEqual(
            (w.bank_name, w.bank_code, w.fee_usd, w.amount_ngn),
            ("GTBank", "058", Decimal("20.00"), Decimal("768000.00")),
        )
        self.assertEqual(
            self.client.get(self.url).json()["balance"]["available_usd"], 500
        )

        over = self.client.post(
            self.url, self.payload(amount_usd="600"), content_type="application/json"
        )
        self.assertIn("amount_usd", over.json()["errors"])

    def test_unapproved_investments_are_not_withdrawable(self, _banks):
        pending = Investment.objects.create(
            project=self.venture,
            investor=self.investor,
            amount=400,
            amount_ngn=640000,
            status="pending_approval",
            payment_status="paid",
            paystack_reference="paid-2",
        )
        balance = self.client.get(self.url).json()["balance"]
        self.assertEqual(
            (balance["available_usd"], balance["awaiting_approval_usd"]), (1000, 400)
        )
        over = self.client.post(
            self.url, self.payload(amount_usd="1200"), content_type="application/json"
        )
        self.assertIn("amount_usd", over.json()["errors"])

        self.client.post(
            f"/api/v1/founder/investments/{pending.id}/review/",
            {"decision": "approve"},
            content_type="application/json",
        )
        balance = self.client.get(self.url).json()["balance"]
        self.assertEqual(
            (balance["available_usd"], balance["awaiting_approval_usd"]), (1400, 0)
        )

    def test_validation_errors_use_api_field_names(self, _banks):
        r = self.client.post(
            self.url,
            self.payload(bank_code="", account_number="12"),
            content_type="application/json",
        )
        errors = r.json()["errors"]
        self.assertIn("bank_code", errors)
        self.assertIn("account_number", errors)

    def test_only_own_approved_ventures(self, _banks):
        self.assertEqual(
            self.client.get(
                f"/api/v1/founder/withdrawals/new/{self.project.id}/"
            ).status_code,
            404,
        )
        self.client.force_login(self.other_founder)
        self.assertEqual(self.client.get(self.url).status_code, 404)

    def test_cancel_and_detail(self, _banks):
        ref = self.client.post(
            self.url, self.payload(), content_type="application/json"
        ).json()["reference"]
        detail = self.client.get(f"/api/v1/founder/withdrawals/{ref}/").json()
        self.assertEqual(detail["account_number"], "••••••6789")
        self.assertTrue(detail["can_cancel"])
        self.assertEqual(
            self.client.post(f"/api/v1/founder/withdrawals/{ref}/cancel/").status_code,
            200,
        )
        self.assertEqual(
            self.client.post(f"/api/v1/founder/withdrawals/{ref}/cancel/").status_code,
            409,
        )
        self.client.force_login(self.other_founder)
        self.assertEqual(
            self.client.get(f"/api/v1/founder/withdrawals/{ref}/").status_code, 404
        )

    @mock.patch(
        "apps.api.founder_views.resolve_account", return_value=("ADA FOUNDER", None)
    )
    def test_resolve_account(self, resolve, _banks):
        r = self.client.post(
            "/api/v1/founder/withdrawals/resolve-account/",
            {"bank_code": "058", "account_number": "0123456789"},
            content_type="application/json",
        )
        self.assertEqual(r.json(), {"account_name": "ADA FOUNDER"})
        resolve.assert_called_once_with("0123456789", "058")
        bad = self.client.post(
            "/api/v1/founder/withdrawals/resolve-account/",
            {"bank_code": "058", "account_number": "12"},
            content_type="application/json",
        )
        self.assertEqual(bad.status_code, 400)


class DashboardTests(FounderTestBase):
    def test_founder_dashboard(self):
        Investment.objects.create(
            project=self.venture,
            investor=self.investor,
            amount=300,
            status="pending_approval",
            payment_status="paid",
            paystack_reference="i2",
        )
        data = self.client.get("/api/v1/dashboard/").json()
        self.assertEqual(data["role"], "founder")
        self.assertEqual(data["stats"]["listings"], 2)
        self.assertEqual(data["stats"]["pending_investments"], 1)

    def test_donor_dashboard_shows_donations(self):
        Donation.objects.create(
            project=self.project,
            donor=self.donor,
            amount=40,
            status="completed",
            paystack_reference="d3",
        )
        self.client.force_login(self.donor)
        data = self.client.get("/api/v1/dashboard/").json()
        self.assertEqual(
            (data["role"], data["stats"]["total_usd"], data["recent"][0]["title"]),
            ("donor", 40, "School Solar"),
        )

    def test_partner_gets_redirect(self):
        self.client.force_login(make_user("partner2", "partner"))
        self.assertEqual(
            self.client.get("/api/v1/dashboard/").json(), {"redirect": "/srt/"}
        )
