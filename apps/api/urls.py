from django.urls import path

from . import auth_views, backer_views, views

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
