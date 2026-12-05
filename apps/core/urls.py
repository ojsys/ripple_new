from django.urls import path

from apps.core.spa import (
    spa_alias,  # these paths are answered by spa_urlpatterns; kept for reverse()
)

app_name = "core"

urlpatterns = [
    path("superadmin/", spa_alias, name="analytics_dashboard"),
    path("superadmin/srt/", spa_alias, name="srt_analytics"),
]
