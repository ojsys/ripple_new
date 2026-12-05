from django.urls import path

from . import auth_views, backer_views, founder_views, views

app_name = 'api'

urlpatterns = [
    path('session/', views.session, name='session'),
    path('home/', views.home, name='home'),
    path('projects/', views.project_list, name='project_list'),
    path('projects/<int:project_id>/checkout/', backer_views.checkout, name='checkout'),
    path('projects/<int:project_id>/donate/', backer_views.donate, name='donate'),
    path('projects/<int:project_id>/invest/', backer_views.invest, name='invest'),
    path('projects/<slug:slug>/', views.project_detail, name='project_detail'),
    path('payments/quote/', backer_views.quote, name='quote'),
    path('dashboard/', founder_views.dashboard, name='dashboard'),
    path('founder/listings/', founder_views.listings, name='founder_listings'),
    path('founder/listings/new/', founder_views.create_listing, name='founder_create_listing'),
    path('founder/listings/options/', founder_views.listing_options, name='founder_listing_options'),
    path('founder/listings/<int:project_id>/', founder_views.listing, name='founder_listing'),
    path('founder/listings/<int:project_id>/updates/', founder_views.add_update, name='founder_add_update'),
    path('founder/listings/<int:project_id>/updates/context/', founder_views.update_context, name='founder_update_context'),
    path('founder/categories/', founder_views.create_category, name='founder_create_category'),
    path('founder/investments/pending/', founder_views.pending_investments, name='founder_pending_investments'),
    path('founder/investments/<int:investment_id>/review/', founder_views.review_investment, name='founder_review_investment'),
    path('founder/withdrawals/', founder_views.withdrawals, name='founder_withdrawals'),
    path('founder/withdrawals/resolve-account/', founder_views.resolve_bank_account, name='founder_resolve_account'),
    path('founder/withdrawals/new/<int:project_id>/', founder_views.new_withdrawal, name='founder_new_withdrawal'),
    path('founder/withdrawals/<str:reference>/', founder_views.withdrawal_detail, name='founder_withdrawal_detail'),
    path('founder/withdrawals/<str:reference>/cancel/', founder_views.cancel_withdrawal, name='founder_cancel_withdrawal'),
    path('me/donations/', backer_views.my_donations, name='my_donations'),
    path('me/investments/', backer_views.my_investments, name='my_investments'),
    path('me/investments/<int:investment_id>/refund/', backer_views.refund_investment, name='refund_investment'),
    path('about/', views.about, name='about'),
    path('newsletter/', views.newsletter_subscribe, name='newsletter'),

    path('auth/login/', auth_views.login_view, name='login'),
    path('auth/signup/', auth_views.signup_view, name='signup'),
    path('auth/signup/options/', auth_views.signup_options, name='signup_options'),
    path('auth/registration-payment/', auth_views.registration_payment, name='registration_payment'),
    path('auth/registration-payment/initialize/', auth_views.registration_payment_initialize, name='registration_payment_initialize'),
    path('auth/password-reset/', auth_views.password_reset, name='password_reset'),
    path('auth/password-reset/<uidb64>/<token>/', auth_views.password_reset_confirm, name='password_reset_confirm'),
    path('auth/complete-profile/', auth_views.complete_profile, name='complete_profile'),
]
