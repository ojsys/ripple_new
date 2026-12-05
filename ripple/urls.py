
from django.contrib import admin
from django.urls import path, re_path, include

from apps.core.spa import spa_view
from django.contrib.auth import views as auth_views
from django.conf import settings
from django.conf.urls.static import static

# Pages served by the React app (frontend/). Listed ahead of the legacy app URLs so
# they take over the same paths; reverse() of the legacy names still yields these URLs.
spa_urlpatterns = [
    path('', spa_view, name='home'),
    path('projects/', spa_view, name='project_list'),
    path('ventures/', spa_view, name='venture_list'),
    # Slugs only: leave projects/create/ and numeric ids to the legacy views.
    re_path(r'^projects/(?P<slug>(?!create/)(?!\d+/)[-\w]+)/$', spa_view, name='project_detail'),
    path('about/', spa_view, name='about_page'),
    path('cms/about/', spa_view, name='cms_about_page'),
]

urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/v1/', include('apps.api.urls')),
    *spa_urlpatterns,
    path('', include('apps.projects.urls')),
    path('accounts/', include('apps.accounts.urls')),
    path('cms/', include('apps.cms.urls')),
    path('core/', include('apps.core.urls')),
    path('funding/', include('apps.funding.urls')),
    path('incubator/', include('apps.incubator.urls')),
    path('payments/', include('apps.payments.urls')),
    path('srt/', include('apps.srt.urls')),
    path('ckeditor/', include('ckeditor_uploader.urls')),
    path('sponsorship/', include('apps.sponsorship.urls')),
    path('lms/', include('apps.lms.urls')),
]

# Add static and media URL patterns for development
if settings.DEBUG:
    urlpatterns += static(settings.STATIC_URL, document_root=settings.STATIC_ROOT)
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
