from apps.core.spa import spa_alias  # these paths are answered by spa_urlpatterns; kept for reverse()
from django.urls import path

app_name = 'core'

urlpatterns = [
    path('superadmin/', spa_alias, name='analytics_dashboard'),
    path('superadmin/srt/', spa_alias, name='srt_analytics'),
]
