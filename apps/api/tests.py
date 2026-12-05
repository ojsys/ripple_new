from datetime import timedelta

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.urls import resolve
from django.utils import timezone

from apps.cms.models import NewsletterSubscriber
from apps.projects.models import Category, Project

User = get_user_model()


def make_user(username, user_type="founder", **extra):
    return User.objects.create_user(
        username=username,
        email=f"{username}@example.com",
        password="pw-12345!",
        user_type=user_type,
        phone_number="0800",
        profile_completed=True,
        **extra,
    )


class ApiTestBase(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.founder = make_user("founder")
        cls.other = make_user("donor", user_type="donor")
        cls.cat = Category.objects.create(name="Agriculture")
        common = dict(
            creator=cls.founder,
            funding_goal=1000,
            description="<p>Story</p>",
            deadline=timezone.now() + timedelta(days=10),
            image="project_images/x.jpg",
        )
        cls.approved = Project.objects.create(
            title="Farm Link",
            slug="farm-link",
            status="approved",
            category=cls.cat,
            **common,
        )
        cls.pending = Project.objects.create(
            title="Hidden", slug="hidden", status="pending", **common
        )
        cls.venture = Project.objects.create(
            title="Solar Co",
            slug="solar-co",
            status="approved",
            listing_type="venture",
            financing_type="equity",
            **common,
        )


class ProjectListTests(ApiTestBase):
    def test_lists_only_approved_projects_of_requested_type(self):
        r = self.client.get("/api/v1/projects/")
        self.assertEqual(r.status_code, 200)
        self.assertEqual([p["slug"] for p in r.json()["results"]], ["farm-link"])

        r = self.client.get("/api/v1/projects/?type=venture")
        self.assertEqual([p["slug"] for p in r.json()["results"]], ["solar-co"])

    def test_filters(self):
        self.assertEqual(
            self.client.get("/api/v1/projects/?category=agriculture").json()["count"], 1
        )
        self.assertEqual(
            self.client.get("/api/v1/projects/?category=Health").json()["count"], 0
        )
        self.assertEqual(self.client.get("/api/v1/projects/?q=farm").json()["count"], 1)
        self.assertEqual(
            self.client.get(
                "/api/v1/projects/?type=venture&financing_type=debt"
            ).json()["count"],
            0,
        )


class ProjectDetailTests(ApiTestBase):
    def test_approved_project_is_public(self):
        r = self.client.get("/api/v1/projects/farm-link/")
        self.assertEqual(r.status_code, 200)
        data = r.json()
        self.assertFalse(data["is_owner"])
        self.assertIsNone(data["actions"]["edit"])
        self.assertEqual(
            data["actions"]["pledge"], f"/projects/{self.approved.id}/pledge/"
        )

    def test_pending_project_hidden_from_public_but_visible_to_owner(self):
        self.assertEqual(self.client.get("/api/v1/projects/hidden/").status_code, 404)
        self.client.force_login(self.other)
        self.assertEqual(self.client.get("/api/v1/projects/hidden/").status_code, 404)
        self.client.force_login(self.founder)
        r = self.client.get("/api/v1/projects/hidden/")
        self.assertEqual(r.status_code, 200)
        self.assertTrue(r.json()["is_owner"])
        self.assertIsNotNone(r.json()["actions"]["edit"])


class SessionTests(ApiTestBase):
    def test_anonymous_session(self):
        data = self.client.get("/api/v1/session/").json()
        self.assertIsNone(data["user"])
        self.assertIn("login", data["urls"])

    def test_role_menu(self):
        self.client.force_login(self.founder)
        user = self.client.get("/api/v1/session/").json()["user"]
        self.assertIn("My projects", [m["label"] for m in user["menu"]])
        self.assertEqual(user["staff_menu"], [])

    def test_incomplete_profile_gets_json_not_redirect(self):
        u = make_user("newbie")
        u.profile_completed = False
        u.save()
        self.client.force_login(u)
        r = self.client.get("/api/v1/projects/")
        self.assertEqual(r.status_code, 403)
        self.assertEqual(r.json()["code"], "profile_incomplete")
        # The session endpoint stays reachable so the app can still render.
        self.assertEqual(self.client.get("/api/v1/session/").status_code, 200)


class NewsletterTests(TestCase):
    def test_subscribe_and_validate(self):
        self.assertEqual(
            self.client.post(
                "/api/v1/newsletter/",
                {"email": "nope"},
                content_type="application/json",
            ).status_code,
            400,
        )
        r = self.client.post(
            "/api/v1/newsletter/",
            {"email": "A@Example.com"},
            content_type="application/json",
        )
        self.assertEqual(r.status_code, 200)
        self.assertTrue(
            NewsletterSubscriber.objects.filter(email="a@example.com").exists()
        )


class SpaRoutingTests(ApiTestBase):
    def test_migrated_paths_resolve_to_spa(self):
        for path in [
            "/",
            "/projects/",
            "/ventures/",
            "/projects/farm-link/",
            "/about/",
            "/cms/about/",
        ]:
            self.assertEqual(resolve(path).func.__name__, "spa_view", path)

    def test_project_paths_do_not_collide_with_slugs(self):
        # create/ and numeric ids must never be read as a project slug.
        self.assertEqual(resolve("/projects/create/").url_name, "create_project")
        self.assertEqual(resolve("/projects/12/").func.__name__, "project_detail_by_id")
        self.assertEqual(resolve("/projects/12/edit/").url_name, "edit_project")

    def test_project_page_has_server_rendered_meta(self):
        with self.settings(VITE_DEV_SERVER="http://localhost:5173"):
            r = self.client.get("/projects/farm-link/")
        self.assertContains(r, "<title>Farm Link · StartUpRipple</title>", html=False)
        self.assertContains(r, 'id="ripple-bootstrap"')
        self.assertContains(r, "http://localhost:5173/@vite/client")
