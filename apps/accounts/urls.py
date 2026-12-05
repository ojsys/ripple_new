from django.contrib.auth import views as auth_views
from django.urls import path

from apps.accounts import impersonation, views
from apps.core.spa import (
    spa_alias,  # these paths are answered by spa_urlpatterns; kept for reverse()
)

app_name = "accounts"

urlpatterns = [
    path("signup/", spa_alias, name="signup"),
    path("login/", spa_alias, name="login"),
    path("logout/", views.user_logout, name="logout"),
    path("dashboard/", spa_alias, name="dashboard"),
    # Superuser support: log in as a user and switch back
    path(
        "impersonate/stop/", impersonation.stop_impersonation, name="stop_impersonation"
    ),
    path(
        "impersonate/<int:user_id>/",
        impersonation.start_impersonation,
        name="start_impersonation",
    ),
    # Password reset URLs with custom templates
    path("password_reset/", spa_alias, name="password_reset"),
    path("password_reset/done/", spa_alias, name="password_reset_done"),
    path("reset/<uidb64>/<token>/", spa_alias, name="password_reset_confirm"),
    path("reset/done/", spa_alias, name="password_reset_complete"),
    path("verify-email/<uidb64>/<token>/", views.verify_email, name="verify_email"),
    path(
        "initiate-email-verification/",
        views.initiate_email_verification,
        name="initiate_email_verification",
    ),
    path("edit-profile/", spa_alias, name="edit_profile"),
    path("profile/", spa_alias, name="profile_view"),
    path(
        "update-profile-image/", views.update_profile_image, name="update_profile_image"
    ),
    path("complete-profile/", spa_alias, name="complete_profile"),
    path("registration-payment/", spa_alias, name="registration_payment"),
    path(
        "initialize-registration-payment/",
        views.initialize_registration_payment,
        name="initialize_registration_payment",
    ),
    path(
        "registration-payment-callback/",
        views.registration_payment_callback,
        name="registration_payment_callback",
    ),
]
