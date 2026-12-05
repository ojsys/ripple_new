
from django.contrib import admin
from django.urls import path, re_path, include

from apps.core.spa import spa_login_required, spa_view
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
    # Auth & onboarding
    path('accounts/login/', spa_view, name='login'),
    path('accounts/signup/', spa_view, name='signup'),
    path('accounts/password_reset/', spa_view, name='password_reset'),
    path('accounts/password_reset/done/', spa_view, name='password_reset_done'),
    path('accounts/reset/<uidb64>/<token>/', spa_view, name='password_reset_confirm'),
    path('accounts/reset/done/', spa_view, name='password_reset_complete'),
    path('accounts/complete-profile/', spa_view, name='complete_profile'),
    path('accounts/registration-payment/', spa_view, name='registration_payment'),
    # Backer flows (Paystack callbacks stay on the legacy views)
    path('projects/<int:project_id>/pledge/', spa_login_required, name='make_pledge'),
    path('projects/<int:project_id>/invest/', spa_login_required, name='investment_proposal'),
    path('my-donations/', spa_login_required, name='my_donations'),
    path('my-investments/', spa_login_required, name='my_investments'),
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
