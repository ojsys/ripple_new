from django.urls import path

from apps.core.spa import (
    spa_alias,  # these paths are answered by spa_urlpatterns; kept for reverse()
)

from . import views

app_name = "incubator"

urlpatterns = [
    path("", spa_alias, name="incubator_page"),
    path("apply/", spa_alias, name="apply"),
    path("thank-you/", spa_alias, name="thank_you"),
]
