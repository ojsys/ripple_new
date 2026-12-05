import io
import shutil
import tempfile
from unittest import mock

from django.core.files.uploadedfile import SimpleUploadedFile
from django.template import engines
from django.test import TestCase, override_settings
from PIL import Image

from apps.accounts.models import FounderProfile
from apps.cms.models import Contact, LegalPage

from .tests import make_user


def png(name="me.png", size=(4, 4)):
    buf = io.BytesIO()
    Image.new("RGB", size, "green").save(buf, "PNG")
    return SimpleUploadedFile(name, buf.getvalue(), content_type="image/png")


class AccountTests(TestCase):
    def setUp(self):
        self.media = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.media, ignore_errors=True)
        override = override_settings(MEDIA_ROOT=self.media)
        override.enable()
        self.addCleanup(override.disable)
        self.user = make_user("acct", first_name="Ada", email_verified=True)
        self.client.force_login(self.user)

    def test_get(self):
        data = self.client.get("/api/v1/account/").json()
        self.assertEqual(data["base"]["first_name"], "Ada")
        self.assertEqual(data["user_type"], "founder")
        self.assertIn("bio", data["profile"])
        self.assertNotIn("email", data["base"])

    def test_save_details_but_never_email_or_role(self):
        r = self.client.post(
            "/api/v1/account/",
            {
                "first_name": "Ada",
                "last_name": "Obi",
                "phone_number": "0801",
                "country": "NG",
                "city": "Lagos",
                "bio": "Building clinics.",
                "email": "someone-else@example.com",
                "user_type": "investor",
            },
        )
        self.assertEqual(r.status_code, 200, r.content)
        self.user.refresh_from_db()
        self.assertEqual(
            (self.user.last_name, self.user.city, self.user.country),
            ("Obi", "Lagos", "NG"),
        )
        # Changing either would bypass role checks or LaunchPadi's email-matched access.
        self.assertEqual(
            (self.user.email, self.user.user_type), ("acct@example.com", "founder")
        )
        self.assertEqual(
            FounderProfile.objects.get(user=self.user).bio, "Building clinics."
        )

    def test_validation_errors(self):
        r = self.client.post(
            "/api/v1/account/", {"first_name": "Ada", "phone_number": ""}
        )
        self.assertEqual(r.status_code, 400)
        self.assertIn("phone_number", r.json()["errors"])
        self.assertIn("bio", r.json()["errors"])

    def test_avatar(self):
        r = self.client.post("/api/v1/account/avatar/", {"profile_image": png()})
        self.assertEqual(r.status_code, 200, r.content)
        self.user.refresh_from_db()
        self.assertTrue(self.user.profile_image.name)
        bad = SimpleUploadedFile("x.png", b"not an image", content_type="image/png")
        self.assertEqual(
            self.client.post(
                "/api/v1/account/avatar/", {"profile_image": bad}
            ).status_code,
            400,
        )

    def test_change_password_keeps_session(self):
        r = self.client.post(
            "/api/v1/account/password/",
            {
                "old_password": "wrong",
                "new_password1": "N3w-pass-word!",
                "new_password2": "N3w-pass-word!",
            },
            content_type="application/json",
        )
        self.assertEqual(r.status_code, 400)
        r = self.client.post(
            "/api/v1/account/password/",
            {
                "old_password": "pw-12345!",
                "new_password1": "N3w-pass-word!",
                "new_password2": "N3w-pass-word!",
            },
            content_type="application/json",
        )
        self.assertEqual(r.status_code, 200, r.content)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password("N3w-pass-word!"))
        self.assertEqual(self.client.get("/api/v1/account/").status_code, 200)

    @mock.patch("apps.api.account_views.send_verification_email", return_value=True)
    def test_verification_email(self, send):
        self.assertIn(
            "already",
            self.client.post("/api/v1/account/verify-email/").json()["detail"],
        )
        send.assert_not_called()
        self.user.email_verified = False
        self.user.save()
        self.assertEqual(
            self.client.post("/api/v1/account/verify-email/").status_code, 200
        )
        send.assert_called_once()

    def test_pages(self):
        for url in ("/accounts/profile/", "/accounts/edit-profile/"):
            self.assertContains(self.client.get(url), 'id="ripple-bootstrap"')
        self.client.logout()
        self.assertTrue(
            self.client.get("/accounts/profile/")["Location"].startswith(
                "/accounts/login/"
            )
        )


class CleanupTests(TestCase):
    def test_unknown_url_is_spa_with_404(self):
        r = self.client.get("/no-such-page/")
        self.assertEqual(r.status_code, 404)
        self.assertContains(r, 'id="ripple-bootstrap"', status_code=404)
        self.assertContains(r, "Page not found", status_code=404)

    def test_error_and_standalone_templates_render_without_context(self):
        # The 500 page is rendered with no request context, so it must not need any.
        django_engine = engines["django"]
        for name in ("500.html", "403.html", "403_csrf.html"):
            html = django_engine.get_template(name).render({})
            self.assertIn("StartUp", html)
            self.assertNotIn("bootstrap", html.lower())

    def test_every_template_compiles(self):
        import pathlib

        from django.conf import settings

        engine = engines["django"]
        dirs = [pathlib.Path(settings.BASE_DIR) / "templates"] + list(
            pathlib.Path(settings.BASE_DIR, "apps").glob("*/templates")
        )
        for d in dirs:
            for f in d.rglob("*.html"):
                engine.get_template(str(f.relative_to(d)))

    def test_old_cached_form_posts_are_sent_back(self):
        user = make_user("poster")
        self.client.force_login(user)
        r = self.client.post("/cms/contact/", {"name": "x"})
        self.assertRedirects(r, "/cms/contact/", fetch_redirect_response=False)

    def test_retired_endpoints_save_nothing(self):
        r = self.client.post(
            "/cms/contact/ajax/",
            {"name": "Spam", "email": "s@example.com", "subject": "s", "message": "m"},
        )
        self.assertEqual(r.status_code, 410)
        self.assertFalse(Contact.objects.exists())
        r = self.client.post("/sponsorship/inquire/", {"organization": "Spam"})
        self.assertRedirects(r, "/sponsorship/", fetch_redirect_response=False)

    def test_retired_pages_redirect(self):
        self.assertRedirects(
            self.client.get("/srt/ventures/"),
            "/srt/invest/",
            fetch_redirect_response=False,
        )
        self.assertRedirects(
            self.client.get("/srt/ventures/old-thing/"),
            "/srt/invest/",
            fetch_redirect_response=False,
        )
        founder = make_user("deleter")
        from datetime import timedelta

        from django.utils import timezone

        from apps.projects.models import Project

        p = Project.objects.create(
            title="T",
            slug="t",
            creator=founder,
            funding_goal=1,
            description="x",
            image="project_images/x.jpg",
            deadline=timezone.now() + timedelta(days=3),
        )
        self.client.force_login(founder)
        self.assertRedirects(
            self.client.get(f"/projects/{p.id}/delete/"),
            f"/projects/{p.id}/edit/",
            fetch_redirect_response=False,
        )

    def test_cookie_policy_is_seeded(self):
        # Seeded by cms.0013 (the test database runs migrations).
        page = LegalPage.objects.get(page_type="cookie_policy")
        self.assertIn("csrftoken", page.content)
        self.assertNotIn("Google Analytics", page.content)
        self.assertEqual(self.client.get("/cms/cookie-policy/").status_code, 200)


class EmailEscapingTests(TestCase):
    def test_approval_email_escapes_applicant_name(self):
        from django.template.loader import render_to_string

        html = render_to_string(
            "incubator/emails/approval_email.html",
            {
                "first_name": '<a href="https://evil.example">Claim</a>',
                "email": "a@example.com",
                "password": "p&ss<1>",
                "user_created": True,
                "login_url": "https://x/login",
                "dashboard_url": "https://x/d",
                "site_url": "https://x",
            },
        )
        self.assertNotIn('<a href="https://evil.example">', html)
        self.assertIn("&lt;a href=", html)
        self.assertIn("p&amp;ss&lt;1&gt;", html)
