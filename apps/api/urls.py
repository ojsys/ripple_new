from django.urls import path

from . import (
    account_views,
    auth_views,
    backer_views,
    content_views,
    founder_views,
    lms_views,
    srt_views,
    staff_views,
    views,
)

app_name = "api"

urlpatterns = [
    path("session/", views.session, name="session"),
    path("home/", views.home, name="home"),
    path("projects/", views.project_list, name="project_list"),
    path("projects/<int:project_id>/checkout/", backer_views.checkout, name="checkout"),
    path("projects/<int:project_id>/donate/", backer_views.donate, name="donate"),
    path("projects/<int:project_id>/invest/", backer_views.invest, name="invest"),
    path("projects/<slug:slug>/", views.project_detail, name="project_detail"),
    path("payments/quote/", backer_views.quote, name="quote"),
    path("dashboard/", founder_views.dashboard, name="dashboard"),
    path("founder/listings/", founder_views.listings, name="founder_listings"),
    path(
        "founder/listings/new/",
        founder_views.create_listing,
        name="founder_create_listing",
    ),
    path(
        "founder/listings/options/",
        founder_views.listing_options,
        name="founder_listing_options",
    ),
    path(
        "founder/listings/<int:project_id>/",
        founder_views.listing,
        name="founder_listing",
    ),
    path(
        "founder/listings/<int:project_id>/updates/",
        founder_views.add_update,
        name="founder_add_update",
    ),
    path(
        "founder/listings/<int:project_id>/updates/context/",
        founder_views.update_context,
        name="founder_update_context",
    ),
    path(
        "founder/categories/",
        founder_views.create_category,
        name="founder_create_category",
    ),
    path(
        "founder/investments/pending/",
        founder_views.pending_investments,
        name="founder_pending_investments",
    ),
    path(
        "founder/investments/<int:investment_id>/review/",
        founder_views.review_investment,
        name="founder_review_investment",
    ),
    path("founder/withdrawals/", founder_views.withdrawals, name="founder_withdrawals"),
    path(
        "founder/withdrawals/resolve-account/",
        founder_views.resolve_bank_account,
        name="founder_resolve_account",
    ),
    path(
        "founder/withdrawals/new/<int:project_id>/",
        founder_views.new_withdrawal,
        name="founder_new_withdrawal",
    ),
    path(
        "founder/withdrawals/<str:reference>/",
        founder_views.withdrawal_detail,
        name="founder_withdrawal_detail",
    ),
    path(
        "founder/withdrawals/<str:reference>/cancel/",
        founder_views.cancel_withdrawal,
        name="founder_cancel_withdrawal",
    ),
    path("content/contact/", content_views.contact, name="content_contact"),
    path("content/team/", content_views.team, name="content_team"),
    path(
        "content/testimonials/", content_views.testimonials, name="content_testimonials"
    ),
    path("content/legal/<str:page_type>/", content_views.legal, name="content_legal"),
    path("programs/incubator/", content_views.incubator, name="programs_incubator"),
    path(
        "programs/incubator/apply/",
        content_views.incubator_apply,
        name="programs_incubator_apply",
    ),
    path(
        "programs/sponsorship/", content_views.sponsorship, name="programs_sponsorship"
    ),
    path("lms/", lms_views.home, name="lms_home"),
    path("lms/enroll/", lms_views.enroll, name="lms_enroll"),
    path("lms/dashboard/", lms_views.dashboard, name="lms_dashboard"),
    path("lms/modules/<int:pk>/", lms_views.module_detail, name="lms_module"),
    path("lms/lessons/<int:pk>/", lms_views.lesson_detail, name="lms_lesson"),
    path(
        "lms/lessons/<int:pk>/complete/",
        lms_views.complete_lesson,
        name="lms_complete_lesson",
    ),
    path(
        "lms/deliverables/<int:pk>/",
        lms_views.submit_deliverable,
        name="lms_submit_deliverable",
    ),
    # Staff
    path("staff/analytics/", staff_views.analytics, name="staff_analytics"),
    path("staff/srt-analytics/", staff_views.srt_analytics, name="staff_srt_analytics"),
    path(
        "staff/token-purchases/",
        staff_views.token_purchases,
        name="staff_token_purchases",
    ),
    path(
        "staff/token-purchases/<int:pk>/confirm/",
        staff_views.confirm_token_purchase,
        name="staff_confirm_token_purchase",
    ),
    path(
        "staff/token-purchases/clean-up/",
        staff_views.clean_up_token_purchases,
        name="staff_clean_up_token_purchases",
    ),
    path(
        "staff/founder-withdrawals/",
        staff_views.founder_withdrawals,
        name="staff_founder_withdrawals",
    ),
    path(
        "staff/founder-withdrawals/sync/",
        staff_views.sync_founder_withdrawals,
        name="staff_sync_founder_withdrawals",
    ),
    path("srt/join/", srt_views.join, name="srt_join"),
    path("srt/overview/", srt_views.overview, name="srt_overview"),
    path("srt/profile/", srt_views.profile, name="srt_profile"),
    path("srt/buy/", srt_views.buy_tokens, name="srt_buy"),
    path("srt/transactions/", srt_views.transactions, name="srt_transactions"),
    path("srt/ventures/", srt_views.ventures, name="srt_ventures"),
    path(
        "srt/ventures/<int:project_id>/invest/",
        srt_views.venture_invest,
        name="srt_venture_invest",
    ),
    path("srt/investments/", srt_views.investments, name="srt_investments"),
    path(
        "srt/investments/<str:reference>/",
        srt_views.investment_detail,
        name="srt_investment_detail",
    ),
    path(
        "srt/investments/<str:reference>/withdraw/",
        srt_views.withdraw_investment,
        name="srt_withdraw_investment",
    ),
    path("srt/withdraw/", srt_views.withdraw, name="srt_withdraw"),
    path("srt/withdrawals/", srt_views.withdrawals, name="srt_withdrawals"),
    path(
        "srt/withdrawals/<str:reference>/",
        srt_views.withdrawal_detail,
        name="srt_withdrawal_detail",
    ),
    path(
        "srt/withdrawals/<str:reference>/cancel/",
        srt_views.cancel_withdrawal,
        name="srt_cancel_withdrawal",
    ),
    path("me/donations/", backer_views.my_donations, name="my_donations"),
    path("me/investments/", backer_views.my_investments, name="my_investments"),
    path(
        "me/investments/<int:investment_id>/refund/",
        backer_views.refund_investment,
        name="refund_investment",
    ),
    path("about/", views.about, name="about"),
    path("newsletter/", views.newsletter_subscribe, name="newsletter"),
    path("auth/login/", auth_views.login_view, name="login"),
    path("auth/signup/", auth_views.signup_view, name="signup"),
    path("auth/signup/options/", auth_views.signup_options, name="signup_options"),
    path(
        "auth/registration-payment/",
        auth_views.registration_payment,
        name="registration_payment",
    ),
    path(
        "auth/registration-payment/initialize/",
        auth_views.registration_payment_initialize,
        name="registration_payment_initialize",
    ),
    path("auth/password-reset/", auth_views.password_reset, name="password_reset"),
    path(
        "auth/password-reset/<uidb64>/<token>/",
        auth_views.password_reset_confirm,
        name="password_reset_confirm",
    ),
    path(
        "auth/complete-profile/", auth_views.complete_profile, name="complete_profile"
    ),
    path("account/", account_views.account, name="account"),
    path("account/avatar/", account_views.avatar, name="account_avatar"),
    path("account/password/", account_views.change_password, name="account_password"),
    path(
        "account/verify-email/",
        account_views.resend_verification,
        name="account_verify_email",
    ),
]
