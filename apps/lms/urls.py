from django.urls import path

from apps.core.spa import (
    spa_alias,  # these paths are answered by spa_urlpatterns; kept for reverse()
)

from . import views

app_name = "lms"

urlpatterns = [
    path("", spa_alias, name="lms_home"),
    path("enroll/", views.lms_enroll, name="lms_enroll"),
    path("dashboard/", spa_alias, name="lms_dashboard"),
    path("module/<int:pk>/", spa_alias, name="module_detail"),
    path("lesson/<int:pk>/", spa_alias, name="lesson_detail"),
    path(
        "deliverable/<int:pk>/submit/",
        views.submit_deliverable,
        name="submit_deliverable",
    ),
]
