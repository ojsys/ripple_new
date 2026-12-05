from django.urls import path

from apps.core.spa import (
    spa_alias,  # these paths are answered by spa_urlpatterns; kept for reverse()
)

from . import views

app_name = "sponsorship"

urlpatterns = [
    path("", spa_alias, name="sponsorship_page"),
    path("inquire/", views.submit_inquiry, name="submit_inquiry"),
    path("thank-you/", spa_alias, name="thank_you"),
]
