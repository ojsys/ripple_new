from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.contrib.auth import views as auth_views
from django.urls import include, path, re_path
from django.views.generic import RedirectView

from apps.core.spa import (
    spa_dashboard,
    spa_founder_only,
    spa_legal,
    spa_lms_only,
    spa_login_required,
    spa_partner_only,
    spa_staff_only,
    spa_view,
)

# Pages served by the React app (frontend/). Listed ahead of the legacy app URLs so
# they take over the same paths; reverse() of the legacy names still yields these URLs.
spa_urlpatterns = [
    path("", spa_view, name="home"),
    path("projects/", spa_view, name="project_list"),
    path("ventures/", spa_view, name="venture_list"),
    # Slugs only: leave projects/create/ and numeric ids to the legacy views.
    re_path(
        r"^projects/(?P<slug>(?!create/)(?!\d+/)[-\w]+)/$",
        spa_view,
        name="project_detail",
    ),
    path("about/", spa_view, name="about_page"),
    path("cms/about/", spa_view, name="cms_about_page"),
    # Auth & onboarding
    path("accounts/login/", spa_view, name="login"),
    path("accounts/signup/", spa_view, name="signup"),
    path("accounts/password_reset/", spa_view, name="password_reset"),
    path("accounts/password_reset/done/", spa_view, name="password_reset_done"),
    path("accounts/reset/<uidb64>/<token>/", spa_view, name="password_reset_confirm"),
    path("accounts/reset/done/", spa_view, name="password_reset_complete"),
    path("accounts/complete-profile/", spa_view, name="complete_profile"),
    path("accounts/registration-payment/", spa_view, name="registration_payment"),
    path("accounts/profile/", spa_login_required, name="profile_view"),
    path("accounts/edit-profile/", spa_login_required, name="edit_profile"),
    # Backer flows (Paystack callbacks stay on the legacy views)
    path("projects/<int:project_id>/pledge/", spa_login_required, name="make_pledge"),
    path(
        "projects/<int:project_id>/invest/",
        spa_login_required,
        name="investment_proposal",
    ),
    path("my-donations/", spa_login_required, name="my_donations"),
    path("my-investments/", spa_login_required, name="my_investments"),
    # Founder
    path("accounts/dashboard/", spa_dashboard, name="dashboard"),
    path("my-projects/", spa_founder_only, name="my_projects"),
    path("projects/create/", spa_founder_only, name="create_project"),
    path("projects/<int:project_id>/edit/", spa_founder_only, name="edit_project"),
    path("projects/<int:project_id>/add-update/", spa_founder_only, name="add_update"),
    path(
        "projects/<int:project_id>/add-reward/",
        RedirectView.as_view(url="/projects/%(project_id)s/edit/?step=rewards"),
        name="add_reward",
    ),
    path(
        "my-ventures/pending-investments/", spa_founder_only, name="pending_investments"
    ),
    path("funding/withdrawals/", spa_founder_only, name="founder_withdrawals"),
    path(
        "funding/withdraw/<int:project_id>/",
        spa_founder_only,
        name="founder_withdrawal_request",
    ),
    # withdrawals/staff/ is the staff payouts page, below.
    re_path(
        r"^funding/withdrawals/(?P<reference>(?!staff/)[^/]+)/$",
        spa_founder_only,
        name="founder_withdrawal_detail",
    ),
    # SRT partner portal. Paystack callback, exports, staff pages and the old
    # admin-created Venture pages (srt/ventures/...) stay on the legacy views.
    path("srt/become-partner/", spa_view, name="become_partner"),
    path("srt/", spa_partner_only, name="srt_dashboard"),
    path("srt/dashboard/", spa_partner_only, name="srt_partner_dashboard"),
    path("srt/buy-tokens/", spa_partner_only, name="buy_tokens"),
    path("srt/invest/", spa_partner_only, name="srt_project_list"),
    path(
        "srt/projects/<int:project_id>/invest/",
        spa_partner_only,
        name="invest_in_project",
    ),
    path("srt/investments/", spa_partner_only, name="srt_my_investments"),
    path(
        "srt/investments/<str:reference>/",
        spa_partner_only,
        name="srt_investment_detail",
    ),
    path(
        "srt/investments/<str:reference>/modify/",
        spa_partner_only,
        name="modify_investment",
    ),
    path("srt/transactions/", spa_partner_only, name="transaction_history"),
    path("srt/profile/", spa_partner_only, name="partner_profile"),
    path("srt/withdraw/", spa_partner_only, name="withdraw_tokens"),
    path("srt/withdrawals/", spa_partner_only, name="my_withdrawals"),
    path("srt/withdrawal/<str:reference>/", spa_partner_only, name="withdrawal_detail"),
    # Content and programmes
    path("cms/contact/", spa_view, name="contact_page"),
    path("cms/team/", spa_view, name="team"),
    path("cms/testimonials/", spa_view, name="testimonials"),
    path("cms/legal/<str:page_type>/", spa_legal(), name="legal_page"),
    path(
        "cms/terms-of-service/", spa_legal("terms_of_service"), name="terms_of_service"
    ),
    path("cms/investor-terms/", spa_legal("investor_terms"), name="investor_terms"),
    path("cms/privacy-policy/", spa_legal("privacy_policy"), name="privacy_policy"),
    path("cms/cookie-policy/", spa_legal("cookie_policy"), name="cookie_policy"),
    path("incubator/", spa_view, name="incubator_page"),
    path("incubator/apply/", spa_view, name="incubator_apply"),
    path("incubator/thank-you/", spa_view, name="incubator_thank_you"),
    path("sponsorship/", spa_view, name="sponsorship_page"),
    path("sponsorship/thank-you/", spa_view, name="sponsorship_thank_you"),
    path("lms/", spa_view, name="lms_home"),
    path("lms/dashboard/", spa_lms_only, name="lms_dashboard"),
    path("lms/module/<int:pk>/", spa_lms_only, name="lms_module"),
    path("lms/lesson/<int:pk>/", spa_lms_only, name="lms_lesson"),
    # Staff. Their old POST actions (confirm, clean up, sync) keep their URLs too.
    path("core/superadmin/", spa_staff_only, name="analytics_dashboard"),
    path("core/superadmin/srt/", spa_staff_only, name="srt_analytics"),
    path(
        "srt/staff/pending-purchases/", spa_staff_only, name="staff_pending_purchases"
    ),
    path(
        "funding/withdrawals/staff/", spa_staff_only, name="staff_founder_withdrawals"
    ),
]

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/v1/", include("apps.api.urls")),
    *spa_urlpatterns,
    path("", include("apps.projects.urls")),
    path("accounts/", include("apps.accounts.urls")),
    path("cms/", include("apps.cms.urls")),
    path("core/", include("apps.core.urls")),
    path("funding/", include("apps.funding.urls")),
    path("incubator/", include("apps.incubator.urls")),
    path("payments/", include("apps.payments.urls")),
    path("srt/", include("apps.srt.urls")),
    path("ckeditor/", include("ckeditor_uploader.urls")),
    path("sponsorship/", include("apps.sponsorship.urls")),
    path("lms/", include("apps.lms.urls")),
]

# Add static and media URL patterns for development
if settings.DEBUG:
    urlpatterns += static(settings.STATIC_URL, document_root=settings.STATIC_ROOT)
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)

handler404 = "apps.core.spa.spa_not_found"
