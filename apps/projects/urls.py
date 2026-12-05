from django.urls import path

from apps.core.spa import (
    spa_alias,  # these paths are answered by spa_urlpatterns; kept for reverse()
)
from apps.projects import views

app_name = "projects"

urlpatterns = [
    # Public views
    path("", spa_alias, name="home"),
    path(
        "subscribe-newsletter/", views.subscribe_newsletter, name="subscribe_newsletter"
    ),
    path("projects/", spa_alias, name="project_list"),
    path("ventures/", spa_alias, name="venture_list"),
    path("about/", spa_alias, name="about_page"),
    # Project management (founders)
    # NOTE: These specific routes must come BEFORE the '<slug:slug>' catch-all
    # below, otherwise 'create' would be matched as a project slug (404).
    path("projects/create/", spa_alias, name="create_project"),
    path("api/categories/create/", views.create_category, name="create_category"),
    # Detail views: the '<int>' route must come before the '<slug>' catch-all,
    # since numeric ids also match the slug pattern.
    path(
        "projects/<int:project_id>/",
        views.project_detail_by_id,
        name="project_detail_by_id",
    ),
    path("projects/<slug:slug>/", spa_alias, name="project_detail"),
    path("projects/<int:project_id>/edit/", spa_alias, name="edit_project"),
    path(
        "projects/<int:project_id>/delete/", views.delete_project, name="delete_project"
    ),
    path("my-projects/", spa_alias, name="my_projects"),
    path("projects/<int:project_id>/add-reward/", spa_alias, name="add_reward"),
    path("projects/<int:project_id>/add-update/", spa_alias, name="add_update"),
    # Donations
    path("projects/<int:project_id>/pledge/", spa_alias, name="make_pledge"),
    path("donation/callback/", views.donation_callback, name="donation_callback"),
    path("my-donations/", spa_alias, name="my_donations"),
    # Investments
    path("projects/<int:project_id>/invest/", spa_alias, name="investment_proposal"),
    path(
        "investment/callback/",
        views.investment_payment_callback,
        name="investment_payment_callback",
    ),
    path("my-investments/", spa_alias, name="my_investments"),
    path("my-ventures/pending-investments/", spa_alias, name="pending_investments"),
    path(
        "investments/<int:investment_id>/approve/",
        views.approve_investment,
        name="approve_investment",
    ),
    path(
        "investments/<int:investment_id>/reject/",
        views.reject_investment,
        name="reject_investment",
    ),
    path(
        "investments/<int:investment_id>/refund/",
        views.request_investment_refund,
        name="request_investment_refund",
    ),
]
