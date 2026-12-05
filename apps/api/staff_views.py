"""Staff pages: platform analytics, SRT analytics, unconfirmed token purchases, founder payouts."""

from django.core.paginator import Paginator
from django.shortcuts import get_object_or_404
from django.urls import NoReverseMatch, reverse
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAdminUser
from rest_framework.response import Response

from apps.core.analytics import platform_context, srt_context
from apps.funding.models import FounderWithdrawalRequest
from apps.funding.paystack_transfer import (
    sync_processing_withdrawals,
    sync_withdrawal_status,
)
from apps.srt import services as srt
from apps.srt.models import TokenPurchaseIntent

STAFF = [IsAdminUser]


def _name(user):
    return (user.get_full_name() or user.username) if user else None


def _admin(obj):
    """Link to the object's Django admin page, so staff can act on a row."""
    try:
        return reverse(
            f"admin:{obj._meta.app_label}_{obj._meta.model_name}_change", args=[obj.pk]
        )
    except NoReverseMatch:
        return None


def _project(p):
    return {"title": p.title, "slug": p.slug, "is_venture": p.is_venture} if p else None


def _scalars(context):
    """Numbers and small dicts as-is; querysets are serialised separately."""
    return {
        k: v
        for k, v in context.items()
        if isinstance(v, (int, float, str, dict, list, type(None)))
        or hasattr(v, "as_tuple")
    }


@api_view(["GET"])
@permission_classes(STAFF)
def analytics(request):
    c = platform_context(request.GET)
    data = _scalars(c)
    data["top_projects"] = [
        {**_project(p), "raised": p.amount_raised, "goal": p.funding_goal}
        for p in c["top_projects"]
    ]
    data["recent_investments"] = [
        {
            "investor": _name(i.investor),
            "project": _project(i.project),
            "amount": i.amount,
            "status": i.status,
            "status_label": i.get_status_display(),
            "created_at": i.created_at,
            "admin_url": _admin(i),
        }
        for i in c["recent_investments"]
    ]
    data["recent_pledges"] = [
        {
            "backer": _name(p.backer),
            "project": _project(p.project),
            "amount": p.amount,
            "created_at": p.pledged_at,
            "admin_url": _admin(p),
        }
        for p in c["recent_pledges"]
    ]
    data["recent_users"] = [
        {
            "name": _name(u),
            "email": u.email,
            "user_type": u.get_user_type_display(),
            "joined": u.date_joined,
            "admin_url": _admin(u),
        }
        for u in c["recent_users"]
    ]
    data["recent_applications"] = [
        {
            "name": a.applicant_name,
            "project": a.project,
            "status": a.status,
            "status_label": a.get_status_display(),
            "created_at": a.application_date,
            "admin_url": _admin(a),
        }
        for a in c["recent_applications"]
    ]
    data["recent_founder_withdrawals"] = [
        {
            "reference": w.reference,
            "founder": _name(w.founder),
            "project": _project(w.project),
            "amount": w.amount_usd,
            "status": w.status,
            "status_label": w.get_status_display(),
            "created_at": w.created_at,
            "admin_url": _admin(w),
        }
        for w in c["recent_founder_withdrawals"]
    ]
    data["links"] = {
        "srt": reverse("core:srt_analytics"),
        "purchases": reverse("srt:staff_pending_purchases"),
        "withdrawals": reverse("funding:staff_founder_withdrawals"),
        "admin": reverse("admin:index"),
    }
    return Response(data)


@api_view(["GET"])
@permission_classes(STAFF)
def srt_analytics(request):
    c = srt_context()
    data = _scalars(c)
    # Unpaid checkouts live as intents; TokenPurchase only ever holds confirmed ones.
    data["unconfirmed_intents"] = TokenPurchaseIntent.objects.count()
    data["top_partners"] = [
        {
            "name": _name(a.partner),
            "balance": a.token_balance,
            "locked": a.locked_tokens,
            "invested": a.total_tokens_invested,
            "admin_url": _admin(a),
        }
        for a in c["top_partners"]
    ]
    data["top_projects_srt"] = [
        {**_project(p), "raised": p.srt_amount_raised} for p in c["top_projects_srt"]
    ]
    data["recent_transactions"] = [
        {
            "reference": t.reference,
            "partner": _name(t.account.partner),
            "type": t.transaction_type,
            "type_label": t.get_transaction_type_display(),
            "amount": t.amount,
            "target": (
                t.project.title
                if t.project
                else (t.venture.title if t.venture else None)
            ),
            "created_at": t.created_at,
        }
        for t in c["recent_transactions"]
    ]
    data["recent_purchases"] = [
        {
            "reference": p.paystack_reference,
            "partner": _name(p.partner),
            "package": p.package.name if p.package else None,
            "tokens": p.tokens + p.bonus_tokens,
            "amount_ngn": p.amount_ngn,
            "status": p.status,
            "status_label": p.get_status_display(),
            "created_at": p.created_at,
            "admin_url": _admin(p),
        }
        for p in c["recent_purchases"]
    ]
    return Response(data)


# ------------------------------------------------------------------ unconfirmed token purchases


@api_view(["GET"])
@permission_classes(STAFF)
def token_purchases(request):
    intents = TokenPurchaseIntent.objects.select_related("partner", "package").order_by(
        "-created_at"
    )
    page = Paginator(intents, 25).get_page(request.GET.get("page"))
    return Response(
        {
            "count": page.paginator.count,
            "page": page.number,
            "pages": page.paginator.num_pages,
            "results": [
                {
                    "id": i.id,
                    "reference": i.paystack_reference,
                    "partner": _name(i.partner),
                    "email": i.partner.email,
                    "package": i.package.name if i.package else None,
                    "tokens": i.tokens,
                    "bonus_tokens": i.bonus_tokens,
                    "amount_ngn": i.amount_ngn,
                    "amount_usd": i.amount_usd,
                    "created_at": i.created_at,
                }
                for i in page
            ],
        }
    )


@api_view(["POST"])
@permission_classes(STAFF)
def confirm_token_purchase(request, pk):
    intent = TokenPurchaseIntent.objects.filter(pk=pk).select_related("partner").first()
    if not intent:
        return Response(
            {
                "level": "info",
                "detail": "This purchase is no longer waiting: it was confirmed or cleaned up already.",
            }
        )
    level, message = srt.staff_confirm_intent(intent)
    return Response(
        {"level": level, "detail": message}, status=200 if level != "error" else 400
    )


@api_view(["POST"])
@permission_classes(STAFF)
def clean_up_token_purchases(request):
    counts = srt.staff_clean_up_intents()
    return Response({**counts, "detail": srt.clean_up_message(counts)})


# ------------------------------------------------------------------ founder payouts


def _withdrawal(w):
    return {
        "reference": w.reference,
        "founder": _name(w.founder),
        "email": w.founder.email,
        "project": _project(w.project),
        "amount_usd": w.amount_usd,
        "fee_usd": w.fee_usd,
        "amount_ngn": w.amount_ngn,
        "status": w.status,
        "status_label": w.get_status_display(),
        "bank": f"{w.bank_name} · {w.account_name}",
        "transfer_code": w.paystack_transfer_code or None,
        "transfer_initiated_at": w.transfer_initiated_at,
        "created_at": w.created_at,
        "completed_at": w.completed_at,
        "admin_notes": w.admin_notes or None,
        "admin_url": _admin(w),
    }


@api_view(["GET"])
@permission_classes(STAFF)
def founder_withdrawals(request):
    in_flight = (
        FounderWithdrawalRequest.objects.filter(
            status__in=["pending", "approved", "processing"]
        )
        .select_related("founder", "project")
        .order_by("transfer_initiated_at", "created_at")
    )
    done = (
        FounderWithdrawalRequest.objects.filter(status="completed")
        .select_related("founder", "project")
        .order_by("-completed_at")[:10]
    )
    rows = [_withdrawal(w) for w in in_flight]
    return Response(
        {
            "in_flight": rows,
            "counts": {
                s: sum(1 for r in rows if r["status"] == s)
                for s in ("pending", "approved", "processing")
            },
            "recently_completed": [_withdrawal(w) for w in done],
            "admin_url": reverse("admin:funding_founderwithdrawalrequest_changelist"),
        }
    )


@api_view(["POST"])
@permission_classes(STAFF)
def sync_founder_withdrawals(request):
    """Ask Paystack about one (reference) or every processing payout. Read-only on Paystack's side."""
    reference = request.data.get("reference")
    if reference:
        w = get_object_or_404(FounderWithdrawalRequest, reference=reference)
        outcome, message = sync_withdrawal_status(w)
        return Response({"outcome": outcome, "detail": f"{w.reference}: {message}"})
    s = sync_processing_withdrawals()
    return Response(
        {
            **{
                k: s.get(k, 0)
                for k in ("checked", "completed", "failed", "pending", "error")
            },
            "problems": [
                r for r in s["results"] if r["outcome"] in ("failed", "error")
            ],
            "detail": (
                f"Checked {s['checked']} withdrawal(s): {s['completed']} completed, {s['failed']} failed, "
                f"{s['pending']} still pending, {s['error']} error(s)."
            ),
        }
    )
