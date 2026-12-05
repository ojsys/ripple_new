"""Founder withdrawal logic shared by the legacy views and the JSON API (apps.api)."""

from decimal import Decimal

from .emails import send_withdrawal_request_to_admin, send_withdrawal_request_to_founder
from .fees import WITHDRAWAL_FEE_RATE, summarise_project_fees
from .models import FounderWithdrawalRequest

MIN_WITHDRAWAL_USD = Decimal("10")


def withdrawable_ventures(founder):
    """Approved ventures the founder can withdraw from."""
    from apps.projects.models import Project

    return Project.objects.filter(
        creator=founder, listing_type="venture", status="approved"
    ).order_by("title")


def balance_summary(project):
    """Available / locked / withdrawn USD for one venture (gross, before the per-request fee)."""
    rows = FounderWithdrawalRequest.objects.filter(
        project=project, status__in=FounderWithdrawalRequest.BALANCE_STATUSES
    )
    available = FounderWithdrawalRequest.get_available_amount(project)
    approved = summarise_project_fees(project, approved_only=True)["gross_total_usd"]
    return {
        # Same basis as get_available_amount, so raised − used = available.
        "raised_usd": approved,
        # Paid in but not yet approved by the founder: withdrawable once approved.
        "awaiting_approval_usd": max(
            Decimal("0"), summarise_project_fees(project)["gross_total_usd"] - approved
        ),
        "available_usd": available,
        "locked_usd": sum(
            (w.gross_debit_usd for w in rows if w.status != "completed"), Decimal("0")
        ),
        "withdrawn_usd": sum(
            (w.gross_debit_usd for w in rows if w.status == "completed"), Decimal("0")
        ),
        "fee_rate": WITHDRAWAL_FEE_RATE,
        "ngn_rate": FounderWithdrawalRequest.NGN_RATE,
        "min_usd": MIN_WITHDRAWAL_USD,
    }


def submit_withdrawal(form, *, project, founder, banks):
    """
    Save a validated FounderWithdrawalForm and notify admin and founder.
    The form's bank_name field carries the Paystack bank code; store both.
    """
    withdrawal = form.save(commit=False)
    withdrawal.project = project
    withdrawal.founder = founder
    code = withdrawal.bank_name
    withdrawal.bank_code = code
    withdrawal.bank_name = dict(banks).get(code, code)
    withdrawal.save()
    send_withdrawal_request_to_admin(withdrawal)
    send_withdrawal_request_to_founder(withdrawal)
    return withdrawal


def success_message(withdrawal):
    return (
        f"Withdrawal request for ${withdrawal.amount_usd:,.2f} submitted. "
        f"A {withdrawal.fee_percent_display} fee of ${withdrawal.fee_usd:,.2f} applies, so you will receive "
        f"₦{withdrawal.amount_ngn:,.2f} once it is approved and processed."
    )
