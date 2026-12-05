from unittest import mock

from django.contrib.auth import get_user_model
from django.contrib.auth.tokens import default_token_generator
from django.core import mail
from django.test import Client, TestCase, override_settings
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_encode

from apps.accounts.models import (
    DonorProfile,
    FounderProfile,
    PartnerProfile,
    PendingRegistration,
)
from apps.srt.models import PartnerCapitalAccount

User = get_user_model()

SIGNUP = {
    "first_name": "Ada",
    "last_name": "Obi",
    "email": "ada@example.com",
    "phone_number": "0803",
    "password": "Ripple-pass-2026",
    "password2": "Ripple-pass-2026",
}


def make_user(username="founder", **extra):
    defaults = dict(
        email=f"{username}@example.com",
        user_type="founder",
        phone_number="0800",
        profile_completed=True,
    )
    defaults.update(extra)
    return User.objects.create_user(
        username=username, password="Old-pass-2026", **defaults
    )


class LoginTests(TestCase):
    def setUp(self):
        self.user = make_user("legacyname", email="legacy@example.com")

    def test_login_with_email_or_username(self):
        for ident in ("legacy@example.com", "LEGACY@example.com", "legacyname"):
            c = Client()
            r = c.post(
                "/api/v1/auth/login/",
                {"identifier": ident, "password": "Old-pass-2026"},
                content_type="application/json",
            )
            self.assertEqual(r.status_code, 200, ident)
            self.assertEqual(r.json()["redirect"], "/")
            self.assertIn("_auth_user_id", c.session)

    def test_bad_password(self):
        r = self.client.post(
            "/api/v1/auth/login/",
            {"identifier": "legacyname", "password": "nope"},
            content_type="application/json",
        )
        self.assertEqual(r.status_code, 400)
        self.assertNotIn("_auth_user_id", self.client.session)

    def test_next_is_validated(self):
        ok = self.client.post(
            "/api/v1/auth/login/",
            {
                "identifier": "legacyname",
                "password": "Old-pass-2026",
                "next": "/my-projects/",
            },
            content_type="application/json",
        )
        self.assertEqual(ok.json()["redirect"], "/my-projects/")
        evil = Client().post(
            "/api/v1/auth/login/",
            {
                "identifier": "legacyname",
                "password": "Old-pass-2026",
                "next": "https://evil.example/",
            },
            content_type="application/json",
        )
        self.assertEqual(evil.json()["redirect"], "/")

    def test_csrf_enforced_for_anonymous_login(self):
        c = Client(enforce_csrf_checks=True)
        r = c.post(
            "/api/v1/auth/login/",
            {"identifier": "legacyname", "password": "Old-pass-2026"},
            content_type="application/json",
        )
        self.assertEqual(r.status_code, 403)
        self.assertEqual(r.json()["code"], "csrf")
        # With the token from the SPA shell it works.
        c.get("/accounts/login/")
        token = c.cookies["csrftoken"].value
        r = c.post(
            "/api/v1/auth/login/",
            {"identifier": "legacyname", "password": "Old-pass-2026"},
            content_type="application/json",
            HTTP_X_CSRFTOKEN=token,
        )
        self.assertEqual(r.status_code, 200)


class SignupTests(TestCase):
    def post(self, **overrides):
        return self.client.post(
            "/api/v1/auth/signup/",
            {**SIGNUP, **overrides},
            content_type="application/json",
        )

    def test_donor_account_created_and_logged_in(self):
        r = self.post(user_type="donor")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json()["redirect"], "/projects/")
        user = User.objects.get(email="ada@example.com")
        self.assertTrue(DonorProfile.objects.filter(user=user).exists())
        self.assertTrue(user.check_password(SIGNUP["password"]))
        self.assertEqual(int(self.client.session["_auth_user_id"]), user.id)

    def test_partner_gets_profile_and_capital_account(self):
        r = self.post(user_type="partner")
        self.assertEqual(r.json()["redirect"], "/srt/")
        user = User.objects.get(email="ada@example.com")
        self.assertTrue(PartnerProfile.objects.filter(user=user).exists())
        self.assertTrue(PartnerCapitalAccount.objects.filter(partner=user).exists())

    def test_founder_goes_to_payment_without_creating_user(self):
        r = self.post(user_type="founder")
        self.assertEqual(r.json()["redirect"], "/accounts/registration-payment/")
        self.assertFalse(User.objects.filter(email="ada@example.com").exists())
        pending = PendingRegistration.objects.get(email="ada@example.com")
        self.assertEqual(self.client.session["pending_registration_id"], pending.id)
        self.assertGreater(pending.amount_usd, 0)
        # Signing up again reuses the same pending registration.
        self.post(user_type="founder")
        self.assertEqual(PendingRegistration.objects.count(), 1)

    def test_validation_errors(self):
        r = self.post(user_type="donor", password2="different")
        self.assertEqual(r.status_code, 400)
        self.assertIn("password2", r.json()["errors"])

        r = self.post(user_type="donor", password="12345678", password2="12345678")
        self.assertIn("password", r.json()["errors"])

        make_user("taken", email="ada@example.com")
        self.assertIn("email", self.post(user_type="donor").json()["errors"])

        self.assertIn("user_type", self.post(user_type="admin").json()["errors"])


@override_settings(PAYSTACK_SECRET_KEY="sk_test_dummy")
class RegistrationPaymentTests(TestCase):
    def setUp(self):
        self.client.post(
            "/api/v1/auth/signup/",
            {**SIGNUP, "user_type": "investor"},
            content_type="application/json",
        )

    def test_status(self):
        data = self.client.get("/api/v1/auth/registration-payment/").json()
        self.assertEqual(data["email"], "ada@example.com")
        self.assertEqual(data["user_type"], "investor")

    def test_no_pending_registration(self):
        r = Client().get("/api/v1/auth/registration-payment/")
        self.assertEqual(r.status_code, 404)
        self.assertEqual(r.json()["code"], "missing")

    @mock.patch("apps.payments.paystack.requests.post")
    def test_initialize_returns_paystack_url_and_allows_retry_after_failure(self, post):
        post.return_value.status_code = 200
        post.return_value.json.return_value = {
            "status": True,
            "data": {
                "authorization_url": "https://checkout.paystack.com/abc",
                "access_code": "x",
                "reference": "r",
            },
        }
        pending = PendingRegistration.objects.get()
        pending.payment_status = "failed"
        pending.save()

        r = self.client.post("/api/v1/auth/registration-payment/initialize/")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(
            r.json()["authorization_url"], "https://checkout.paystack.com/abc"
        )
        sent = post.call_args.kwargs["json"]
        self.assertTrue(
            sent["callback_url"].endswith("/accounts/registration-payment-callback/")
        )
        pending.refresh_from_db()
        self.assertEqual(pending.payment_status, "pending")
        self.assertEqual(sent["reference"], pending.paystack_reference)

    @mock.patch("apps.payments.paystack.requests.post")
    def test_initialize_paystack_error(self, post):
        post.return_value.status_code = 200
        post.return_value.json.return_value = {
            "status": False,
            "message": "Invalid key",
        }
        r = self.client.post("/api/v1/auth/registration-payment/initialize/")
        self.assertEqual(r.status_code, 502)
        self.assertIn("Invalid key", r.json()["detail"])


class PasswordResetTests(TestCase):
    def setUp(self):
        self.user = make_user()
        mail.outbox.clear()  # drop the welcome email sent on user creation

    def test_request_sends_email_with_spa_link_and_does_not_leak_accounts(self):
        r = self.client.post(
            "/api/v1/auth/password-reset/",
            {"email": "founder@example.com"},
            content_type="application/json",
        )
        self.assertEqual(r.status_code, 200)
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn("/accounts/reset/", mail.outbox[0].body)

        r2 = self.client.post(
            "/api/v1/auth/password-reset/",
            {"email": "nobody@example.com"},
            content_type="application/json",
        )
        self.assertEqual(r2.json(), r.json())
        self.assertEqual(len(mail.outbox), 1)

    def test_confirm(self):
        uid = urlsafe_base64_encode(force_bytes(self.user.pk))
        token = default_token_generator.make_token(self.user)
        url = f"/api/v1/auth/password-reset/{uid}/{token}/"
        self.assertEqual(self.client.get(url).status_code, 200)

        bad = self.client.post(
            url,
            {"new_password1": "Fresh-pass-2026", "new_password2": "nope"},
            content_type="application/json",
        )
        self.assertIn("new_password2", bad.json()["errors"])

        ok = self.client.post(
            url,
            {"new_password1": "Fresh-pass-2026", "new_password2": "Fresh-pass-2026"},
            content_type="application/json",
        )
        self.assertEqual(ok.status_code, 200)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password("Fresh-pass-2026"))
        # Token is single-use.
        self.assertEqual(self.client.get(url).status_code, 400)

    def test_garbage_link(self):
        self.assertEqual(
            self.client.get("/api/v1/auth/password-reset/xx/yy/").status_code, 400
        )


class CompleteProfileTests(TestCase):
    def setUp(self):
        self.user = make_user(profile_completed=False)
        self.client.force_login(self.user)

    def test_incomplete_user_is_sent_to_spa_complete_profile(self):
        r = self.client.get("/projects/")
        self.assertRedirects(
            r, "/accounts/complete-profile/", fetch_redirect_response=False
        )
        self.assertEqual(
            self.client.get("/accounts/complete-profile/").status_code, 200
        )
        self.assertEqual(
            self.client.get("/api/v1/auth/complete-profile/").status_code, 200
        )

    def test_founder_profile_required_fields_then_success(self):
        r = self.client.post(
            "/api/v1/auth/complete-profile/",
            {"first_name": "Ada", "last_name": "Obi", "phone_number": "0803"},
        )
        self.assertEqual(r.status_code, 400)
        self.assertIn("bio", r.json()["errors"])

        r = self.client.post(
            "/api/v1/auth/complete-profile/",
            {
                "first_name": "Ada",
                "last_name": "Obi",
                "phone_number": "0803",
                "bio": "Building AgriTech.",
                "company_name": "FarmCo",
            },
        )
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json()["redirect"], "/accounts/dashboard/")
        self.user.refresh_from_db()
        self.assertTrue(self.user.profile_completed)
        self.assertEqual(
            FounderProfile.objects.get(user=self.user).company_name, "FarmCo"
        )

    def test_requires_login(self):
        self.assertEqual(
            Client().get("/api/v1/auth/complete-profile/").status_code, 403
        )


class WelcomeEmailVerificationTests(TestCase):
    def test_link_in_welcome_email_verifies_the_account(self):
        import re

        mail.outbox.clear()
        user = make_user("newfounder")
        body = (
            mail.outbox[0].alternatives[0][0]
            if mail.outbox[0].alternatives
            else mail.outbox[0].body
        )
        path = re.search(r'(/accounts/verify-email/[^/"\s]+/[^/"\s]+/)', body).group(1)
        r = self.client.get(path)
        self.assertRedirects(r, "/accounts/login/", fetch_redirect_response=False)
        user.refresh_from_db()
        self.assertTrue(user.email_verified)
