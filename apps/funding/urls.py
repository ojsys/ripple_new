from django.urls import path
from apps.funding import views

app_name = 'funding'

urlpatterns = [
    path('withdraw/<int:project_id>/', views.founder_withdrawal_request, name='founder_withdrawal_request'),
    path('withdrawals/', views.founder_withdrawals, name='founder_withdrawals'),
    # Staff: check processing withdrawals against Paystack (must come before <reference>)
    path('withdrawals/staff/', views.staff_founder_withdrawals, name='staff_founder_withdrawals'),
    path('withdrawals/staff/sync/', views.staff_sync_founder_withdrawals, name='staff_sync_founder_withdrawals'),
    path('withdrawals/staff/sync/api/', views.api_sync_founder_withdrawals, name='api_sync_founder_withdrawals'),
    path('withdrawals/<str:reference>/', views.founder_withdrawal_detail, name='founder_withdrawal_detail'),
    path('withdrawals/<str:reference>/cancel/', views.cancel_founder_withdrawal, name='cancel_founder_withdrawal'),
]
