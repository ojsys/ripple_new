import csv
import uuid
from io import BytesIO

from django.conf import settings
from django.contrib import messages
from django.contrib.auth.decorators import login_required
from django.http import HttpResponse, JsonResponse
from django.shortcuts import get_object_or_404, redirect
from django.urls import reverse
from django.utils import timezone
from django.views.decorators.http import require_POST
from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

from . import services as srt_services
from .email_utils import (
    send_token_purchase_confirmation_to_user,
    send_token_purchase_notification_to_admin,
    send_withdrawal_completed_to_user,
)
from .models import (
    PartnerCapitalAccount,
    SRTTransaction,
    TokenPurchase,
    TokenPurchaseIntent,
    TokenWithdrawal,
)
from .paystack_utils import verify_transaction


def partner_required(view_func):
    """Decorator to ensure user is an SRT partner (either by user_type or is_srt_partner flag)"""

    def wrapper(request, *args, **kwargs):
        if not request.user.is_authenticated:
            messages.error(request, "Please log in to access the partner dashboard.")
            return redirect("accounts:login")
        # Check if user is an SRT partner (either by user_type or is_srt_partner flag)
        is_partner = request.user.user_type == "partner" or getattr(
            request.user, "is_srt_partner", False
        )
        if not is_partner:
            messages.info(
                request, "Become an SRT Partner to access investment opportunities."
            )
            return redirect("srt:become_partner")
        return view_func(request, *args, **kwargs)

    return wrapper


def get_or_create_capital_account(user):
    """Get or create a partner's capital account"""
    account, created = PartnerCapitalAccount.objects.get_or_create(partner=user)
    return account


def generate_unique_srt_reference():
    """Return an SRT payment reference not used by any TokenPurchase or intent."""
    while True:
        reference = f"SRT-{uuid.uuid4().hex[:12].upper()}"
        if (
            not TokenPurchase.objects.filter(paystack_reference=reference).exists()
            and not TokenPurchaseIntent.objects.filter(
                paystack_reference=reference
            ).exists()
        ):
            return reference


def finalize_successful_purchase(reference):
    """Record a confirmed-successful payment: create the TokenPurchase from its
    intent, credit the partner, send emails, and remove the intent. Idempotent.

    Returns (purchase, credited):
      purchase  – the TokenPurchase, or None if the reference is unknown.
      credited  – True only when tokens were actually credited on this call.
    """
    from django.db import transaction

    # The callback, the reconcile cron and the staff page can race on the same
    # reference: lock the rows so tokens are credited exactly once.
    with transaction.atomic():
        purchase = (
            TokenPurchase.objects.select_for_update()
            .filter(paystack_reference=reference)
            .first()
        )
        if purchase:
            credited = (
                purchase.complete_purchase()
                if purchase.status != "successful"
                else False
            )
        else:
            intent = (
                TokenPurchaseIntent.objects.select_for_update()
                .filter(paystack_reference=reference)
                .first()
            )
            if not intent:
                return None, False
            PartnerCapitalAccount.objects.select_for_update().filter(
                pk=intent.account_id
            ).first()
            purchase, credited = intent.to_purchase()
            intent.delete()
    if credited:
        send_token_purchase_confirmation_to_user(purchase)
        send_token_purchase_notification_to_admin(purchase)
    return purchase, credited


@login_required
@partner_required
@require_POST
def initialize_token_purchase(request):
    """Initialize Paystack payment for token purchase"""
    try:
        url = srt_services.start_token_purchase(
            user=request.user,
            tokens=request.POST.get("tokens"),
            callback_url=request.build_absolute_uri(
                reverse("srt:token_purchase_callback")
            ),
        )
    except srt_services.SRTError as e:
        return JsonResponse({"error": str(e)}, status=400)
    except srt_services.PaystackError as e:
        return JsonResponse({"error": str(e)}, status=400)
    return JsonResponse({"authorization_url": url})


@login_required
def token_purchase_callback(request):
    """Handle Paystack callback for token purchases"""
    reference = request.GET.get("reference")

    if not reference:
        messages.error(request, "Invalid payment reference.")
        return redirect("srt:buy_tokens")

    # Verify with Paystack
    status, error = verify_transaction(reference)
    if error:
        messages.error(request, f"Error verifying payment: {error}")
        return redirect("srt:dashboard")

    if status == "success":
        try:
            purchase, credited = finalize_successful_purchase(reference)
        except Exception as complete_error:
            messages.error(
                request,
                f"An internal error occurred while processing your purchase: "
                f"{complete_error}. Please contact support.",
            )
            return redirect("srt:dashboard")

        if credited:
            messages.success(
                request,
                f"Payment successful! {purchase.total_tokens} SRT tokens have been added to your account.",
            )
        elif purchase:
            messages.info(request, "This purchase has already been processed.")
        else:
            messages.error(
                request,
                "We could not match this payment to a purchase. Please contact support.",
            )
    else:
        # Not paid (abandoned/failed) — nothing is recorded; the intent is left for
        # the reconciliation cron to clean up.
        messages.error(
            request,
            "Your payment was not completed. If you were charged, please contact support.",
        )

    return redirect("srt:dashboard")


def staff_required(view_func):
    """Decorator to ensure the user is a StartUpRipple staff member."""

    def wrapper(request, *args, **kwargs):
        if not request.user.is_authenticated:
            messages.error(request, "Please log in to continue.")
            return redirect("accounts:login")
        if not request.user.is_staff:
            messages.error(request, "You do not have permission to access that page.")
            return redirect("srt:dashboard")
        return view_func(request, *args, **kwargs)

    return wrapper


@staff_required
@require_POST
def staff_confirm_purchase(request, pk):
    """Verify a pending intent against Paystack and, if paid, credit the partner."""
    from .services import staff_confirm_intent

    intent = get_object_or_404(TokenPurchaseIntent, pk=pk)
    level, message = staff_confirm_intent(intent)
    getattr(messages, level)(request, message)
    return redirect("srt:staff_pending_purchases")


@staff_required
@require_POST
def staff_delete_unsuccessful_purchases(request):
    """Verify every pending intent; credit the paid ones and delete the ones that failed."""
    from .services import clean_up_message, staff_clean_up_intents

    messages.success(request, clean_up_message(staff_clean_up_intents()))
    return redirect("srt:staff_pending_purchases")


@login_required
@partner_required
@require_POST
def cancel_withdrawal(request, reference):
    """Cancel a pending withdrawal request"""
    withdrawal = get_object_or_404(
        TokenWithdrawal, reference=reference, partner=request.user, status="pending"
    )

    if withdrawal.cancel():
        messages.success(request, "Withdrawal request cancelled successfully.")
    else:
        messages.error(request, "Unable to cancel this withdrawal request.")

    return redirect("srt:withdraw_tokens")


# ============================================
# PROJECT SRT INVESTMENT
# ============================================

# ============================================
# VENTURE FOUNDER TOKEN WITHDRAWALS
# ============================================

# Founder withdrawals are handled in one place (apps.funding). These old SRT
# URLs stay alive so existing links and emails land on the right page.


@login_required
def venture_withdraw_tokens(request, project_id):
    return redirect("funding:founder_withdrawal_request", project_id=project_id)


@login_required
def venture_withdrawal_detail(request, reference):
    return redirect("funding:founder_withdrawal_detail", reference=reference)


@login_required
def my_venture_withdrawals(request):
    return redirect("funding:founder_withdrawals")


@login_required
def cancel_venture_withdrawal(request, reference):
    return redirect("funding:founder_withdrawal_detail", reference=reference)


# ============================================
# EXPORT FUNCTIONS
# ============================================


def create_excel_workbook(title, headers, data, column_widths=None):
    """Helper function to create styled Excel workbook"""
    wb = Workbook()
    ws = wb.active
    ws.title = title

    # Define styles
    header_font = Font(bold=True, color="FFFFFF")
    header_fill = PatternFill(
        start_color="1E3A5F", end_color="1E3A5F", fill_type="solid"
    )
    header_alignment = Alignment(horizontal="center", vertical="center")
    thin_border = Border(
        left=Side(style="thin"),
        right=Side(style="thin"),
        top=Side(style="thin"),
        bottom=Side(style="thin"),
    )

    # Write headers
    for col, header in enumerate(headers, 1):
        cell = ws.cell(row=1, column=col, value=header)
        cell.font = header_font
        cell.fill = header_fill
        cell.alignment = header_alignment
        cell.border = thin_border

    # Write data
    for row_num, row_data in enumerate(data, 2):
        for col_num, value in enumerate(row_data, 1):
            cell = ws.cell(row=row_num, column=col_num, value=value)
            cell.border = thin_border
            cell.alignment = Alignment(vertical="center")

    # Set column widths
    if column_widths:
        for col, width in enumerate(column_widths, 1):
            ws.column_dimensions[get_column_letter(col)].width = width
    else:
        # Auto-fit columns (approximate)
        for col in range(1, len(headers) + 1):
            ws.column_dimensions[get_column_letter(col)].width = 18

    return wb


@login_required
@partner_required
def export_my_withdrawals_excel(request):
    """Export user's withdrawals to Excel"""
    withdrawals = TokenWithdrawal.objects.filter(partner=request.user).order_by(
        "-created_at"
    )

    headers = [
        "Reference",
        "Tokens (SRT)",
        "Fee (NGN)",
        "Amount (NGN)",
        "Bank Name",
        "Account Number",
        "Account Name",
        "Status",
        "Created Date",
        "Processed Date",
        "Completed Date",
    ]

    data = []
    for w in withdrawals:
        data.append(
            [
                w.reference,
                float(w.tokens),
                float(w.fee) if w.fee else 0,
                float(w.amount_ngn),
                w.get_bank_name_display(),
                w.account_number,
                w.account_name,
                w.get_status_display(),
                w.created_at.strftime("%Y-%m-%d %H:%M") if w.created_at else "",
                w.processed_at.strftime("%Y-%m-%d %H:%M") if w.processed_at else "",
                w.completed_at.strftime("%Y-%m-%d %H:%M") if w.completed_at else "",
            ]
        )

    wb = create_excel_workbook(
        "My Withdrawals", headers, data, [15, 15, 15, 15, 25, 15, 25, 15, 18, 18, 18]
    )

    # Create response
    response = HttpResponse(
        content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    )
    filename = f"my_withdrawals_{timezone.now().strftime('%Y%m%d_%H%M%S')}.xlsx"
    response["Content-Disposition"] = f'attachment; filename="{filename}"'

    # Save workbook to response
    buffer = BytesIO()
    wb.save(buffer)
    buffer.seek(0)
    response.write(buffer.getvalue())

    return response


@login_required
@partner_required
def export_my_transactions_excel(request):
    """Export user's transactions to Excel"""
    account = get_or_create_capital_account(request.user)
    transactions = SRTTransaction.objects.filter(account=account).order_by(
        "-created_at"
    )

    headers = [
        "Reference",
        "Type",
        "Amount (SRT)",
        "Balance After",
        "Venture",
        "Description",
        "Payment Reference",
        "Date",
    ]

    data = []
    for t in transactions:
        data.append(
            [
                t.reference,
                t.get_transaction_type_display(),
                float(t.amount),
                float(t.balance_after),
                t.venture.title if t.venture else "",
                t.description or "",
                t.payment_reference or "",
                t.created_at.strftime("%Y-%m-%d %H:%M") if t.created_at else "",
            ]
        )

    wb = create_excel_workbook(
        "My Transactions", headers, data, [18, 18, 15, 15, 25, 40, 20, 18]
    )

    response = HttpResponse(
        content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    )
    filename = f"my_transactions_{timezone.now().strftime('%Y%m%d_%H%M%S')}.xlsx"
    response["Content-Disposition"] = f'attachment; filename="{filename}"'

    buffer = BytesIO()
    wb.save(buffer)
    buffer.seek(0)
    response.write(buffer.getvalue())

    return response


@login_required
@partner_required
def export_my_transactions_csv(request):
    """Export user's transactions to CSV"""
    account = get_or_create_capital_account(request.user)
    transactions = SRTTransaction.objects.filter(account=account).order_by(
        "-created_at"
    )

    response = HttpResponse(content_type="text/csv")
    filename = f"my_transactions_{timezone.now().strftime('%Y%m%d_%H%M%S')}.csv"
    response["Content-Disposition"] = f'attachment; filename="{filename}"'

    writer = csv.writer(response)
    writer.writerow(
        [
            "Reference",
            "Type",
            "Amount (SRT)",
            "Balance After",
            "Venture",
            "Description",
            "Payment Reference",
            "Date",
        ]
    )

    for t in transactions:
        writer.writerow(
            [
                t.reference,
                t.get_transaction_type_display(),
                float(t.amount),
                float(t.balance_after),
                t.venture.title if t.venture else "",
                t.description or "",
                t.payment_reference or "",
                t.created_at.strftime("%Y-%m-%d %H:%M") if t.created_at else "",
            ]
        )

    return response


@login_required
@partner_required
def export_my_withdrawals_csv(request):
    """Export user's withdrawals to CSV"""
    withdrawals = TokenWithdrawal.objects.filter(partner=request.user).order_by(
        "-created_at"
    )

    response = HttpResponse(content_type="text/csv")
    filename = f"my_withdrawals_{timezone.now().strftime('%Y%m%d_%H%M%S')}.csv"
    response["Content-Disposition"] = f'attachment; filename="{filename}"'

    writer = csv.writer(response)
    writer.writerow(
        [
            "Reference",
            "Tokens (SRT)",
            "Fee (NGN)",
            "Amount (NGN)",
            "Bank Name",
            "Account Number",
            "Account Name",
            "Status",
            "Created Date",
            "Processed Date",
            "Completed Date",
        ]
    )

    for w in withdrawals:
        writer.writerow(
            [
                w.reference,
                float(w.tokens),
                float(w.fee) if w.fee else 0,
                float(w.amount_ngn),
                w.get_bank_name_display(),
                w.account_number,
                w.account_name,
                w.get_status_display(),
                w.created_at.strftime("%Y-%m-%d %H:%M") if w.created_at else "",
                w.processed_at.strftime("%Y-%m-%d %H:%M") if w.processed_at else "",
                w.completed_at.strftime("%Y-%m-%d %H:%M") if w.completed_at else "",
            ]
        )

    return response


# ---------------------------------------------------------------------------
# Paystack Transfer Webhook
# ---------------------------------------------------------------------------
import hashlib
import hmac as _hmac
import json as _json
import logging

from django.views.decorators.csrf import csrf_exempt

logger = logging.getLogger(__name__)


def _handle_transfer_event(event, data):
    """Handle transfer.success / transfer.failed events (SRT withdrawals)."""
    reference = data.get("reference", "")
    transfer_code = data.get("transfer_code", "")
    if not reference:
        return

    try:
        withdrawal = TokenWithdrawal.objects.get(reference=reference)
    except TokenWithdrawal.DoesNotExist:
        return

    if event == "transfer.success":
        if withdrawal.status in ("processing", "approved"):
            withdrawal.complete(payment_ref=transfer_code or reference)
            send_withdrawal_completed_to_user(withdrawal)

    elif event == "transfer.failed":
        if withdrawal.status == "processing":
            failure_reason = data.get("failures") or [{}]
            reason_msg = (
                failure_reason[0].get("reason", "Unknown reason")
                if failure_reason
                else "Unknown reason"
            )
            note = f"[Transfer failed – {reason_msg}] Paystack ref: {transfer_code}"
            withdrawal.status = "approved"
            withdrawal.admin_notes = (withdrawal.admin_notes + "\n" + note).strip()
            withdrawal.save(update_fields=["status", "admin_notes"])


def _handle_charge_event(data):
    """Handle charge.success events — record & credit the SRT token purchase from
    its intent even if the buyer never returns to the callback URL (e.g. closes the tab).
    """
    reference = data.get("reference", "")
    if not reference or data.get("status") != "success":
        return

    # Only our token-purchase references have an intent; others (donations, etc.)
    # are ignored by finalize_successful_purchase.
    finalize_successful_purchase(reference)


@csrf_exempt
def paystack_transfer_webhook(request):
    """
    Single entry point for Paystack event webhooks. Paystack delivers *all*
    events to one configured URL, so this handler dispatches by event type:

      transfer.success / transfer.failed → SRT withdrawal handling
      charge.success                     → SRT token purchase auto-confirm

    Paystack signs each request with HMAC-SHA512 using PAYSTACK_SECRET_KEY.
    The signature is in the 'x-paystack-signature' request header.
    """
    if request.method != "POST":
        return HttpResponse(status=405)

    # Verify Paystack signature
    signature = request.headers.get("x-paystack-signature", "")
    computed = _hmac.new(
        settings.PAYSTACK_SECRET_KEY.encode(),
        request.body,
        hashlib.sha512,
    ).hexdigest()
    if not _hmac.compare_digest(signature, computed):
        return HttpResponse(status=400)

    try:
        payload = _json.loads(request.body)
    except Exception:
        return HttpResponse(status=400)

    event = payload.get("event", "")
    data = payload.get("data", {})

    try:
        if event.startswith("transfer."):
            _handle_transfer_event(event, data)
        elif event == "charge.success":
            _handle_charge_event(data)
    except Exception:
        logger.exception("Paystack webhook failed handling event %s", event)
        # Return 500 so Paystack retries the webhook later
        return HttpResponse(status=500)

    # Acknowledge everything else so Paystack stops retrying
    return HttpResponse(status=200)
