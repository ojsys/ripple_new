import shutil
import tempfile
from datetime import timedelta

from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from django.urls import resolve
from django.utils import timezone

from apps.cms.models import Contact, ContactPage, LegalPage, TeamMember
from apps.incubator.models import IncubatorAcceleratorPage, IncubatorApplication
from apps.lms.models import (
    LMSCourse,
    LMSDeliverable,
    LMSDeliverableSubmission,
    LMSEnrollment,
    LMSLesson,
    LMSLessonProgress,
    LMSModule,
)
from apps.sponsorship.models import SponsorshipInquiry, SponsorshipTier

from .tests import make_user

MEDIA = tempfile.mkdtemp(prefix="ripple-test-media-")


class PublicFormBase(TestCase):
    def setUp(self):
        cache.clear()  # throttle counters


class ContactTests(PublicFormBase):
    def test_page_and_submit(self):
        page = ContactPage.load()
        page.map_embed_code = '<iframe src="https://www.google.com/maps/embed?pb=x&amp;y=1" onload="x()"></iframe>'
        page.save()
        page.faqs.create(question="Fees?", answer="Small.", order=1)
        data = self.client.get("/api/v1/content/contact/").json()
        self.assertEqual(data["map_src"], "https://www.google.com/maps/embed?pb=x&y=1")
        self.assertEqual(data["faqs"], [{"question": "Fees?", "answer": "Small."}])

        r = self.client.post(
            "/api/v1/content/contact/",
            {"name": "A", "email": "bad"},
            content_type="application/json",
        )
        self.assertEqual(set(r.json()["errors"]), {"email", "subject", "message"})
        body = {
            "name": "Ada",
            "email": "ada@example.com",
            "subject": "Hi",
            "message": "Hello",
        }
        self.assertEqual(
            self.client.post(
                "/api/v1/content/contact/", body, content_type="application/json"
            ).status_code,
            200,
        )
        self.assertEqual(Contact.objects.count(), 1)

    def test_map_only_from_google(self):
        page = ContactPage.load()
        page.map_embed_code = '<iframe src="https://evil.example/maps/x"></iframe>'
        page.save()
        self.assertIsNone(self.client.get("/api/v1/content/contact/").json()["map_src"])

    def test_honeypot_and_throttle(self):
        body = {
            "name": "Bot",
            "email": "b@example.com",
            "subject": "s",
            "message": "m",
            "company_website": "spam.example",
        }
        self.assertEqual(
            self.client.post(
                "/api/v1/content/contact/", body, content_type="application/json"
            ).status_code,
            200,
        )
        self.assertEqual(Contact.objects.count(), 0)
        for _ in range(20):
            self.client.post(
                "/api/v1/content/contact/", {}, content_type="application/json"
            )
        self.assertEqual(
            self.client.post(
                "/api/v1/content/contact/", {}, content_type="application/json"
            ).status_code,
            429,
        )
        self.assertEqual(self.client.get("/api/v1/content/contact/").status_code, 200)

    def test_anonymous_post_requires_csrf(self):
        from django.test import Client

        c = Client(enforce_csrf_checks=True)
        r = c.post(
            "/api/v1/content/contact/", {"name": "A"}, content_type="application/json"
        )
        self.assertEqual(r.json()["code"], "csrf")


class TeamAndLegalTests(TestCase):
    def setUp(self):
        LegalPage.objects.all().delete()  # the seed migration creates them

    def test_team_bio_is_sanitized(self):
        TeamMember.objects.create(
            name="Ada", position="CEO", bio="<p>Hi</p><script>x()</script>"
        )
        self.assertEqual(
            self.client.get("/api/v1/content/team/").json()["results"][0]["bio"],
            "<p>Hi</p>",
        )

    def test_legal_page_spa_or_404(self):
        LegalPage.objects.create(
            page_type="privacy_policy",
            title="Privacy",
            content="<h2>One</h2><img src=x onerror=alert(1)>",
        )
        data = self.client.get("/api/v1/content/legal/privacy_policy/").json()
        self.assertEqual(data["content"], '<h2>One</h2><img src="x">')
        self.assertEqual(
            self.client.get("/api/v1/content/legal/cookie_policy/").status_code, 404
        )

        with self.settings(VITE_DEV_SERVER="http://localhost:5173"):
            r = self.client.get("/cms/privacy-policy/")
            self.assertContains(r, 'id="ripple-bootstrap"')
            self.assertContains(r, "<title>Privacy · StartUpRipple</title>", html=False)
            # Not in the CMS: a real 404 (the old placeholder templates are gone).
            self.assertEqual(self.client.get("/cms/cookie-policy/").status_code, 404)
        self.assertEqual(self.client.get("/cms/legal/nonsense/").status_code, 404)

    def test_legal_type_migration(self):
        from importlib import import_module

        from django.apps import apps as global_apps

        migration = import_module("apps.cms.migrations.0012_rename_legal_page_types")
        LegalPage.objects.bulk_create(
            [
                LegalPage(page_type="terms", title="T", content="x"),
                LegalPage(page_type="investment_risk", title="R", content="x"),
            ]
        )
        migration.forwards(global_apps, None)
        self.assertEqual(
            sorted(LegalPage.objects.values_list("page_type", flat=True)),
            ["investor_terms", "terms_of_service"],
        )


@override_settings(MEDIA_ROOT=MEDIA)
class IncubatorTests(PublicFormBase):
    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(MEDIA, ignore_errors=True)

    def open_applications(self, **kw):
        page = IncubatorAcceleratorPage.load()
        page.is_accepting_applications = True
        page.application_deadline = None
        for k, v in kw.items():
            setattr(page, k, v)
        page.save()

    def payload(self, **kw):
        return {
            "applicant_name": "Ada Lovelace",
            "applicant_email": "ada@example.com",
            "project": "FarmLink",
            "industry": "AgriTech",
            "stage": "idea",
            "application_text": "Line one\nline two\n\n<b>Para</b>",
            **kw,
        }

    def test_closed(self):
        self.open_applications(is_accepting_applications=False)
        self.assertFalse(
            self.client.get("/api/v1/programs/incubator/apply/").json()["open"]
        )
        self.assertEqual(
            self.client.post(
                "/api/v1/programs/incubator/apply/", self.payload()
            ).status_code,
            409,
        )
        self.open_applications(application_deadline=timezone.now() - timedelta(days=1))
        self.assertEqual(
            self.client.post(
                "/api/v1/programs/incubator/apply/", self.payload()
            ).status_code,
            409,
        )

    def test_apply_with_deck(self):
        self.open_applications()
        deck = SimpleUploadedFile(
            "deck.pdf", b"%PDF-1.4 test", content_type="application/pdf"
        )
        r = self.client.post(
            "/api/v1/programs/incubator/apply/", self.payload(pitch_deck=deck)
        )
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(r.json()["redirect"], "/incubator/thank-you/")
        app = IncubatorApplication.objects.get()
        self.assertEqual(
            app.application_text,
            "<p>Line one<br>line two</p><p>&lt;b&gt;Para&lt;/b&gt;</p>",
        )
        self.assertTrue(app.pitch_deck.name.startswith("pitch_decks/"))

    def test_deck_must_be_pdf_or_powerpoint(self):
        self.open_applications()
        exe = SimpleUploadedFile(
            "deck.exe", b"MZ", content_type="application/octet-stream"
        )
        r = self.client.post(
            "/api/v1/programs/incubator/apply/", self.payload(pitch_deck=exe)
        )
        self.assertIn("pitch_deck", r.json()["errors"])
        r = self.client.post(
            "/api/v1/programs/incubator/apply/",
            self.payload(applicant_email="nope", project=""),
        )
        self.assertEqual(set(r.json()["errors"]), {"applicant_email", "project"})

    def test_page(self):
        data = self.client.get("/api/v1/programs/incubator/").json()
        self.assertEqual(
            len(data["curriculum"]["weeks"]), 12
        )  # fallback weeks when no LMS modules
        self.assertEqual(data["stats"][0]["label"], "weeks")


class SponsorshipTests(PublicFormBase):
    def test_enquiry(self):
        tier = SponsorshipTier.objects.create(
            name="Gold",
            price_usd=10000,
            tagline="t",
            description="<p>d</p>",
            benefits="<ul><li>b</li></ul>",
        )
        data = self.client.get("/api/v1/programs/sponsorship/").json()
        self.assertEqual(data["tiers"][0]["price"], "$10,000")
        body = {
            "company_name": "Acme",
            "contact_name": "Ada",
            "contact_email": "ada@acme.example",
            "organization_type": "ngo",
            "tier": str(tier.id),
            "program_interest": "AgriTech cohort",
            "budget_range": "tbd",
        }
        r = self.client.post(
            "/api/v1/programs/sponsorship/", body, content_type="application/json"
        )
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(SponsorshipInquiry.objects.get().tier, tier)
        r = self.client.post(
            "/api/v1/programs/sponsorship/",
            {"company_name": "x"},
            content_type="application/json",
        )
        self.assertIn("program_interest", r.json()["errors"])


@override_settings(MEDIA_ROOT=MEDIA)
class LmsTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.student = make_user("student")
        cls.outsider = make_user("outsider")
        cls.course = LMSCourse.objects.create(
            title="LaunchPadi", slug="lp", description="<p>Course</p>"
        )
        cls.w1 = LMSModule.objects.create(
            course=cls.course,
            title="Mindset",
            week_number=1,
            overview="o",
            learning_objectives="l",
            order=1,
        )
        cls.w2 = LMSModule.objects.create(
            course=cls.course,
            title="Problems",
            week_number=2,
            overview="o",
            learning_objectives="l",
            order=2,
        )
        cls.l1 = LMSLesson.objects.create(
            module=cls.w1, title="One", content="<p>1</p><script>x</script>", order=1
        )
        cls.l2 = LMSLesson.objects.create(
            module=cls.w1, title="Two", content="<p>2</p>", order=2
        )
        cls.l3 = LMSLesson.objects.create(
            module=cls.w2, title="Three", content="<p>3</p>", order=1
        )
        cls.d2 = LMSDeliverable.objects.create(
            module=cls.w2,
            title="Problem statement",
            description="d",
            format_guidance="1 page",
        )
        LMSEnrollment.objects.create(user=cls.student, course=cls.course)

    def setUp(self):
        self.client.force_login(self.student)

    def test_access(self):
        self.client.force_login(self.outsider)
        self.assertEqual(self.client.get("/api/v1/lms/dashboard/").status_code, 403)
        self.assertFalse(self.client.get("/api/v1/lms/").json()["can_access"])
        self.assertRedirects(
            self.client.get("/lms/dashboard/"), "/lms/", fetch_redirect_response=False
        )
        # Applying isn't enough: the application must be approved.
        app = IncubatorApplication.objects.create(
            project="p",
            applicant_name="o",
            applicant_email="OUTSIDER@example.com",
            industry="x",
        )
        self.assertEqual(self.client.get("/api/v1/lms/dashboard/").status_code, 403)
        app.status = "rejected"
        app.save()
        self.assertEqual(self.client.get("/api/v1/lms/dashboard/").status_code, 403)
        IncubatorApplication.objects.filter(pk=app.pk).update(
            status="approved"
        )  # skip the provisioning signal
        self.assertEqual(self.client.get("/api/v1/lms/dashboard/").status_code, 200)

    def test_self_enrolled_applicant_loses_access_until_approved(self):
        # Under the old rule a pending applicant could enroll themselves.
        IncubatorApplication.objects.create(
            project="p",
            applicant_name="s",
            applicant_email="student@example.com",
            industry="x",
            status="waitlisted",
        )
        self.assertEqual(self.client.get("/api/v1/lms/dashboard/").status_code, 403)
        dash = self.client.get("/api/v1/dashboard/").json()
        self.assertIn("lms", dash)
        self.assertIsNone(dash["lms"])
        IncubatorApplication.objects.update(status="approved")
        self.assertEqual(self.client.get("/api/v1/lms/dashboard/").status_code, 200)

    def test_progression_unlocks_next_week(self):
        dash = self.client.get("/api/v1/lms/dashboard/").json()
        self.assertEqual(
            [(m["unlocked"], m["current"]) for m in dash["modules"]],
            [(True, True), (False, False)],
        )
        self.assertEqual(dash["next_lesson"]["id"], self.l1.id)
        self.assertEqual(
            self.client.get(f"/api/v1/lms/modules/{self.w2.id}/").json()["code"],
            "locked",
        )
        self.assertEqual(
            self.client.post(f"/api/v1/lms/lessons/{self.l3.id}/complete/").status_code,
            403,
        )

        lesson = self.client.get(f"/api/v1/lms/lessons/{self.l1.id}/").json()
        self.assertEqual(lesson["content"], "<p>1</p>")
        self.assertEqual(lesson["next"]["id"], self.l2.id)
        self.assertEqual(
            self.client.post(f"/api/v1/lms/lessons/{self.l1.id}/complete/").json()[
                "next"
            ]["id"],
            self.l2.id,
        )
        r = self.client.post(f"/api/v1/lms/lessons/{self.l2.id}/complete/").json()
        self.assertEqual((r["next"], r["module_percent"]), (None, 100))

        dash = self.client.get("/api/v1/lms/dashboard/").json()
        self.assertEqual(
            [(m["unlocked"], m["current"]) for m in dash["modules"]],
            [(True, False), (True, True)],
        )
        self.assertEqual(dash["percent"], 66)
        self.assertEqual(
            self.client.get(f"/api/v1/lms/modules/{self.w2.id}/").status_code, 200
        )

    def test_deliverable_needs_unlocked_week_and_valid_file(self):
        url = f"/api/v1/lms/deliverables/{self.d2.id}/"
        # Week 2 is locked: the legacy endpoint used to accept this.
        self.assertEqual(
            self.client.post(url, {"submission_text": "x"}).status_code, 400
        )
        r = self.client.post(
            f"/lms/deliverable/{self.d2.id}/submit/", {"submission_text": "x"}
        )
        self.assertEqual(r.status_code, 302)
        self.assertFalse(LMSDeliverableSubmission.objects.exists())

        for lesson in (self.l1, self.l2):
            LMSLessonProgress.objects.create(
                enrollment=LMSEnrollment.objects.get(user=self.student), lesson=lesson
            )
        bad = SimpleUploadedFile("x.html", b"<script>", content_type="text/html")
        self.assertIn(
            "PDF", self.client.post(url, {"file_upload": bad}).json()["detail"]
        )
        self.assertEqual(
            self.client.post(url, {"submission_text": ""}).status_code, 400
        )
        r = self.client.post(url, {"submission_text": "My problem statement"})
        self.assertEqual(r.status_code, 201)
        r = self.client.post(url, {"submission_text": "Revised"})
        self.assertEqual(
            (r.status_code, r.json()["submission"]["text"]), (200, "Revised")
        )
        LMSDeliverableSubmission.objects.update(status="approved")
        self.assertEqual(
            self.client.post(url, {"submission_text": "again"}).status_code, 400
        )

    def test_outsider_cannot_submit_through_legacy_route(self):
        self.client.force_login(self.outsider)
        self.client.post(
            f"/lms/deliverable/{self.d2.id}/submit/", {"submission_text": "x"}
        )
        self.assertFalse(LMSDeliverableSubmission.objects.exists())


class Phase6RoutingTests(TestCase):
    def test_routes(self):
        for path in [
            "/cms/contact/",
            "/cms/team/",
            "/incubator/",
            "/incubator/apply/",
            "/sponsorship/",
            "/lms/",
        ]:
            self.assertEqual(self.client.get(path).status_code, 200, path)
        self.assertEqual(
            resolve("/sponsorship/inquire/").func.__name__, "submit_inquiry"
        )
        self.assertEqual(resolve("/lms/enroll/").func.__name__, "lms_enroll")
        self.assertEqual(
            self.client.get("/lms/lesson/1/").status_code, 302
        )  # login required


class SeededLegalPagesTests(TestCase):
    def test_seeded_pages_are_reachable(self):
        # Seeded by an older migration under the old type names, renamed by 0012.
        types = set(LegalPage.objects.values_list("page_type", flat=True))
        self.assertTrue(
            {"terms_of_service", "investor_terms", "privacy_policy"} <= types, types
        )
        self.assertEqual(
            self.client.get("/api/v1/content/legal/terms_of_service/").status_code, 200
        )
