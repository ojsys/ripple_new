from django.urls import path
from django.views.generic import RedirectView

from apps.core.spa import (
    spa_alias,  # these paths are answered by spa_urlpatterns; kept for reverse()
)

from . import views

app_name = "srt"

urlpatterns = [
    # Become a Partner (no auth required for viewing, login required for POST)
    path("become-partner/", spa_alias, name="become_partner"),
    # Dashboard
    path("", spa_alias, name="dashboard"),
    path("dashboard/", spa_alias, name="partner_dashboard"),
    # Token Management
    path("buy-tokens/", spa_alias, name="buy_tokens"),
    path(
        "initialize-purchase/",
        views.initialize_token_purchase,
        name="initialize_purchase",
    ),
    path(
        "token-purchase-callback/",
        views.token_purchase_callback,
        name="token_purchase_callback",
    ),
    # Token Withdrawal
    path("withdraw/", spa_alias, name="withdraw_tokens"),
    path("withdrawals/", spa_alias, name="my_withdrawals"),
    path(
        "withdrawals/export/excel/",
        views.export_my_withdrawals_excel,
        name="export_withdrawals_excel",
    ),
    path(
        "withdrawals/export/csv/",
        views.export_my_withdrawals_csv,
        name="export_withdrawals_csv",
    ),
    path("withdrawal/<str:reference>/", spa_alias, name="withdrawal_detail"),
    path(
        "withdrawal/<str:reference>/cancel/",
        views.cancel_withdrawal,
        name="cancel_withdrawal",
    ),
    # SRT-enabled Projects (browsable by partners)
    path("invest/", spa_alias, name="srt_project_list"),
    # The old admin-created Venture pages are retired: nothing links to them and partners
    # invest in approved venture listings from /srt/invest/. Existing investments in them
    # still show under My investments.
    path("ventures/", RedirectView.as_view(url="/srt/invest/"), name="venture_list"),
    path(
        "ventures/<slug:slug>/",
        RedirectView.as_view(url="/srt/invest/"),
        name="venture_detail",
    ),
    path(
        "ventures/<slug:slug>/invest/",
        RedirectView.as_view(url="/srt/invest/"),
        name="invest",
    ),
    # Investments
    path("investments/", spa_alias, name="my_investments"),
    path("investments/<str:reference>/", spa_alias, name="investment_detail"),
    path("investments/<str:reference>/modify/", spa_alias, name="modify_investment"),
    # Transactions
    path("transactions/", spa_alias, name="transaction_history"),
    path(
        "transactions/export/excel/",
        views.export_my_transactions_excel,
        name="export_transactions_excel",
    ),
    path(
        "transactions/export/csv/",
        views.export_my_transactions_csv,
        name="export_transactions_csv",
    ),
    # Profile
    path("profile/", spa_alias, name="partner_profile"),
    # Project SRT Investment
    path("projects/<int:project_id>/invest/", spa_alias, name="invest_in_project"),
    # Venture Founder Token Withdrawals
    path(
        "projects/<int:project_id>/venture-withdraw/",
        views.venture_withdraw_tokens,
        name="venture_withdraw_tokens",
    ),
    path(
        "venture-withdrawals/",
        views.my_venture_withdrawals,
        name="my_venture_withdrawals",
    ),
    path(
        "venture-withdrawal/<str:reference>/",
        views.venture_withdrawal_detail,
        name="venture_withdrawal_detail",
    ),
    path(
        "venture-withdrawal/<str:reference>/cancel/",
        views.cancel_venture_withdrawal,
        name="cancel_venture_withdrawal",
    ),
    # Paystack Transfer Webhook (no auth — verified by HMAC signature)
    path(
        "webhooks/paystack/transfer/",
        views.paystack_transfer_webhook,
        name="paystack_transfer_webhook",
    ),
    # Staff: confirm stuck token purchases
    path("staff/pending-purchases/", spa_alias, name="staff_pending_purchases"),
    path(
        "staff/pending-purchases/<int:pk>/confirm/",
        views.staff_confirm_purchase,
        name="staff_confirm_purchase",
    ),
    path(
        "staff/pending-purchases/delete-unsuccessful/",
        views.staff_delete_unsuccessful_purchases,
        name="staff_delete_unsuccessful_purchases",
    ),
]
