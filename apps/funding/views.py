import hmac

from django.conf import settings
from django.contrib import messages
from django.contrib.auth.decorators import login_required
from django.http import JsonResponse
from django.shortcuts import get_object_or_404, redirect
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_POST

from .models import FounderWithdrawalRequest
from .paystack_transfer import sync_processing_withdrawals, sync_withdrawal_status


@login_required
def cancel_founder_withdrawal(request, reference):
    """Cancel a pending withdrawal request."""
    withdrawal = get_object_or_404(
        FounderWithdrawalRequest,
        reference=reference,
        founder=request.user,
        status="pending",
    )
    if withdrawal.cancel():
        messages.success(request, "Withdrawal request cancelled.")
    else:
        messages.error(request, "Unable to cancel this request.")
    return redirect("funding:founder_withdrawals")


# ============================================
# STAFF: PAYSTACK TRANSFER STATUS CHECKS
# ============================================


def _staff_only(request):
    if not request.user.is_staff:
        messages.error(request, "You do not have permission to access that page.")
        return redirect("accounts:dashboard")
    return None


@login_required
@require_POST
def staff_sync_founder_withdrawals(request):
    """Check one (?reference=) or all processing withdrawals with Paystack."""
    denied = _staff_only(request)
    if denied:
        return denied

    reference = request.POST.get("reference")
    if reference:
        wr = get_object_or_404(FounderWithdrawalRequest, reference=reference)
        outcome, msg = sync_withdrawal_status(wr)
        level = {
            "completed": messages.SUCCESS,
            "failed": messages.WARNING,
            "error": messages.ERROR,
        }.get(outcome, messages.INFO)
        messages.add_message(request, level, f"{wr.reference}: {msg}")
    else:
        s = sync_processing_withdrawals()
        messages.success(
            request,
            f"Checked {s['checked']} withdrawal(s): {s['completed']} completed, {s['failed']} failed, "
            f"{s['pending']} still pending, {s['error']} error(s).",
        )
        for r in s["results"]:
            if r["outcome"] in ("failed", "error"):
                messages.warning(request, f"{r['reference']}: {r['message']}")
    return redirect("funding:staff_founder_withdrawals")


@csrf_exempt
@require_POST
def api_sync_founder_withdrawals(request):
    """Token-authenticated endpoint for scripts/check_founder_withdrawals.js.
    Expects header  Authorization: Bearer <WITHDRAWAL_SYNC_TOKEN>."""
    expected = settings.WITHDRAWAL_SYNC_TOKEN
    supplied = request.headers.get("Authorization", "").removeprefix("Bearer ").strip()
    if not expected or not hmac.compare_digest(supplied, expected):
        return JsonResponse({"error": "unauthorized"}, status=401)
    return JsonResponse(sync_processing_withdrawals())
