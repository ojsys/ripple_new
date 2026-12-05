from django.urls import path

from apps.core.spa import (
    spa_alias,  # these paths are answered by spa_urlpatterns; kept for reverse()
)
from apps.funding import views

app_name = "funding"

urlpatterns = [
    path("withdraw/<int:project_id>/", spa_alias, name="founder_withdrawal_request"),
    path("withdrawals/", spa_alias, name="founder_withdrawals"),
    # Staff: check processing withdrawals against Paystack (must come before <reference>)
    path("withdrawals/staff/", spa_alias, name="staff_founder_withdrawals"),
    path(
        "withdrawals/staff/sync/",
        views.staff_sync_founder_withdrawals,
        name="staff_sync_founder_withdrawals",
    ),
    path(
        "withdrawals/staff/sync/api/",
        views.api_sync_founder_withdrawals,
        name="api_sync_founder_withdrawals",
    ),
    path("withdrawals/<str:reference>/", spa_alias, name="founder_withdrawal_detail"),
    path(
        "withdrawals/<str:reference>/cancel/",
        views.cancel_founder_withdrawal,
        name="cancel_founder_withdrawal",
    ),
]
