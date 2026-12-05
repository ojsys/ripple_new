"""SRT partner portal endpoints: tokens, venture investments, withdrawals, transactions."""

import math
from datetime import timedelta
from decimal import Decimal, InvalidOperation

from django.db.models import Q, Sum
from django.shortcuts import get_object_or_404
from django.urls import reverse
from django.utils import timezone
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import BasePermission, IsAuthenticated
from rest_framework.response import Response

from apps.projects.models import Category, Project
from apps.srt import services as srt
from apps.srt.forms import WithdrawalForm
from apps.srt.models import SRTTransaction, TokenWithdrawal, VentureInvestment

from .auth_views import form_error
from .serializers import ProjectCardSerializer, media_url


class IsPartner(BasePermission):
    message = "Become an SRT partner to use this."

    def has_permission(self, request, view):
        return srt.is_partner(request.user)


PARTNER = [IsAuthenticated, IsPartner]


def _page(request, qs, size):
    try:
        page = max(1, int(request.GET.get("page", 1)))
    except ValueError:
        page = 1
    total = qs.count()
    pages = max(1, math.ceil(total / size))
    page = min(page, pages)
    return qs[(page - 1) * size : page * size], {
        "page": page,
        "pages": pages,
        "count": total,
    }


def _account(account):
    return {
        "balance": account.token_balance,
        "locked": account.locked_tokens,
        "available": account.available_tokens,
        "spendable": srt.spendable_tokens(account),
        "reserved": srt.reserved_for_withdrawal(account),
        "purchased": account.total_tokens_purchased,
        "invested": account.total_tokens_invested,
        "earned": account.total_tokens_earned,
        "available_ngn": account.available_tokens * srt.TOKEN_RATE_NGN,
    }


def _refresh_expected(investments):
    """Project terms can change after investing; keep expected returns in step (legacy behaviour)."""
    stale = []
    for inv in investments:
        if inv.project_id and inv.status == "active":
            correct = inv.project.calculate_srt_expected_return(inv.tokens_invested)
            if inv.expected_return != correct:
                inv.expected_return = correct
                stale.append(inv)
    if stale:
        VentureInvestment.objects.bulk_update(stale, ["expected_return"])


def _investment_row(request, inv):
    target = inv.investment_target
    project = inv.project
    return {
        "reference": inv.reference,
        "status": inv.status,
        "status_label": inv.get_status_display(),
        "tokens": inv.tokens_invested,
        "expected_return": inv.expected_return,
        "actual_return": inv.actual_return,
        "interest": inv.expected_return - inv.tokens_invested,
        "invested_at": inv.investment_date,
        "maturity_date": inv.maturity_date,
        "days_to_maturity": inv.days_to_maturity,
        "target": {
            "title": target.title if target else "Investment",
            "slug": project.slug if project else None,
            "id": project.id if project else None,
            "image": media_url(request, project.image) if project else None,
            "company_name": project.company_name if project else None,
            "annual_rate": project.get_srt_annual_rate() if project else None,
            "duration_months": project.get_srt_duration_months() if project else None,
        },
    }


def _tx_row(t):
    target = t.project or t.venture
    return {
        "reference": t.reference,
        "type": t.transaction_type,
        "type_label": t.get_transaction_type_display(),
        "amount": t.amount,
        "balance_after": t.balance_after,
        "description": t.description,
        "target": target.title if target else None,
        "created_at": t.created_at,
    }


def _withdrawal_row(w, full=False):
    row = {
        "reference": w.reference,
        "status": w.status,
        "status_label": w.get_status_display(),
        "tokens": w.tokens,
        "fee_ngn": w.fee,
        "amount_ngn": w.amount_ngn,
        "created_at": w.created_at,
        "completed_at": w.completed_at,
    }
    if full:
        row.update(
            {
                "bank": w.get_bank_name_display(),
                "account_name": w.account_name,
                "account_number": (
                    f"••••••{w.account_number[-4:]}" if w.account_number else ""
                ),
                "admin_notes": w.admin_notes,
                "processed_at": w.processed_at,
                "payment_reference": w.payment_reference,
                "can_cancel": w.status == "pending",
            }
        )
    return row


def _srt_terms(project):
    return {
        "annual_rate": project.get_srt_annual_rate(),
        "duration_months": project.get_srt_duration_months(),
        "minimum": project.minimum_investment,
        "maximum": project.maximum_investment,
        "goal": project.srt_funding_goal,
        "raised": project.srt_amount_raised,
        "remaining": project.srt_remaining_amount if project.srt_funding_goal else None,
        "investors": project.srt_investor_count,
        "percent": round(float(project.srt_percent_funded), 1),
    }


# ---------------------------------------------------------------- partnership


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def join(request):
    if not request.data.get("agree_terms"):
        return form_error({"agree_terms": ["Please accept the terms to continue."]})
    srt.become_partner(request.user)
    return Response(
        {
            "detail": "Welcome to SRT! You can now buy tokens and invest in ventures.",
            "redirect": reverse("srt:dashboard"),
        }
    )


@api_view(["GET"])
@permission_classes(PARTNER)
def overview(request):
    user = request.user
    account = srt.get_account(user)
    investments = VentureInvestment.objects.filter(partner=user).select_related(
        "project", "venture"
    )
    active = investments.filter(status="active")
    _refresh_expected(list(active))
    soon = timezone.now().date() + timedelta(days=30)
    ventures = (
        Project.objects.filter(
            listing_type="venture", status="approved", deadline__gte=timezone.now()
        )
        .select_related("category", "creator")
        .order_by("-is_featured", "-created_at")[:3]
    )
    profile = getattr(user, "partner_profile", None)
    return Response(
        {
            "first_name": user.first_name or user.username,
            "partner_id": profile.partner_id if profile else None,
            "account": _account(account),
            "stats": {
                "invested": active.aggregate(t=Sum("tokens_invested"))["t"] or 0,
                "expected": active.aggregate(t=Sum("expected_return"))["t"] or 0,
                "active": active.count(),
                "earned": investments.filter(status="matured").aggregate(
                    t=Sum("actual_return")
                )["t"]
                or 0,
            },
            "investments": [
                _investment_row(request, i)
                for i in active.order_by("maturity_date")[:5]
            ],
            "maturing_soon": active.filter(maturity_date__lte=soon).count(),
            "transactions": [
                _tx_row(t)
                for t in SRTTransaction.objects.filter(account=account).select_related(
                    "project", "venture"
                )[:6]
            ],
            "ventures": ProjectCardSerializer(
                ventures, many=True, context={"request": request}
            ).data,
            "token_rate_ngn": srt.TOKEN_RATE_NGN,
        }
    )


@api_view(["GET"])
@permission_classes(PARTNER)
def profile(request):
    user = request.user
    p = getattr(user, "partner_profile", None)
    return Response(
        {
            "name": user.get_full_name() or user.username,
            "email": user.email,
            "phone": user.phone_number,
            "avatar": media_url(
                request, p.image if p and p.image else user.profile_image
            ),
            "partner_since": user.srt_partner_since,
            "email_verified": getattr(user, "email_verified", False),
            "profile": (
                {
                    "partner_id": p.partner_id,
                    "accreditation": p.get_accreditation_status_display(),
                    "accreditation_status": p.accreditation_status,
                    "kyc_completed": p.kyc_completed,
                    "risk_profile": p.get_risk_profile_display(),
                    "monthly_limit_ngn": p.monthly_investment_limit,
                    "company_name": p.company_name,
                    "occupation": p.occupation,
                    "bio": p.bio,
                }
                if p
                else None
            ),
            "address": [
                v
                for v in (
                    user.address_line1,
                    user.address_line2,
                    user.city,
                    user.state_province,
                    user.country,
                )
                if v
            ],
            "account": _account(srt.get_account(user)),
            "edit_url": reverse("accounts:edit_profile"),
        }
    )


# ---------------------------------------------------------------- tokens


@api_view(["GET", "POST"])
@permission_classes(PARTNER)
def buy_tokens(request):
    if request.method == "GET":
        try:
            tokens = int(request.GET.get("tokens") or 0)
        except ValueError:
            tokens = 0
        return Response(
            {
                "allowance": srt.purchase_allowance(request.user),
                "token_rate_ngn": srt.TOKEN_RATE_NGN,
                "quote": srt.token_quote(tokens) if tokens > 0 else None,
                "account": _account(srt.get_account(request.user)),
                "month": timezone.now().strftime("%B %Y"),
            }
        )
    try:
        url = srt.start_token_purchase(
            user=request.user,
            tokens=request.data.get("tokens"),
            callback_url=request.build_absolute_uri(
                reverse("srt:token_purchase_callback")
            ),
        )
    except srt.SRTError as e:
        return form_error({"tokens": [str(e)]})
    except srt.PaystackError as e:
        return Response({"detail": str(e)}, status=502)
    return Response({"authorization_url": url})


@api_view(["GET"])
@permission_classes(PARTNER)
def transactions(request):
    qs = SRTTransaction.objects.filter(
        account=srt.get_account(request.user)
    ).select_related("project", "venture")
    kind = request.GET.get("type", "")
    if kind:
        qs = qs.filter(transaction_type=kind)
    rows, page = _page(request, qs, 20)
    return Response(
        {
            "results": [_tx_row(t) for t in rows],
            **page,
            "types": [
                {"value": v, "label": l} for v, l in SRTTransaction.TRANSACTION_TYPES
            ],
            "exports": {
                "csv": reverse("srt:export_transactions_csv"),
                "excel": reverse("srt:export_transactions_excel"),
            },
        }
    )


# ---------------------------------------------------------------- ventures and investing


@api_view(["GET"])
@permission_classes(PARTNER)
def ventures(request):
    qs = Project.objects.filter(
        listing_type="venture", status="approved"
    ).select_related("category", "creator")
    q = request.GET.get("q", "").strip()
    if q:
        qs = qs.filter(
            Q(title__icontains=q)
            | Q(short_description__icontains=q)
            | Q(company_name__icontains=q)
        )
    for field in ("risk_level", "stage"):
        if request.GET.get(field):
            qs = qs.filter(**{field: request.GET[field]})
    if request.GET.get("category"):
        qs = qs.filter(category_id=request.GET["category"])
    rows, page = _page(request, qs.order_by("-is_featured", "-created_at"), 12)
    invested = set(
        VentureInvestment.objects.filter(
            partner=request.user,
            project__in=[p.id for p in rows],
            status__in=("pending", "active"),
        ).values_list("project_id", flat=True)
    )
    cards = ProjectCardSerializer(rows, many=True, context={"request": request}).data
    for card, p in zip(cards, rows):
        card["srt"] = _srt_terms(p)
        card["invested"] = p.id in invested
    return Response(
        {
            "results": cards,
            **page,
            "filters": {
                "categories": list(
                    Category.objects.filter(
                        project__listing_type="venture", project__status="approved"
                    )
                    .distinct()
                    .order_by("name")
                    .values("id", "name")
                ),
                "stages": [
                    {"value": v, "label": l}
                    for v, l in Project._meta.get_field("stage").choices or []
                ],
                "risk_levels": [
                    {"value": v, "label": l}
                    for v, l in Project._meta.get_field("risk_level").choices or []
                ],
            },
            "account": _account(srt.get_account(request.user)),
        }
    )


@api_view(["GET", "POST"])
@permission_classes(PARTNER)
def venture_invest(request, project_id):
    project = get_object_or_404(
        Project.objects.select_related("category", "creator"),
        id=project_id,
        listing_type="venture",
    )
    if request.method == "POST":
        try:
            amount = Decimal(str(request.data.get("amount", "")))
        except InvalidOperation:
            return form_error({"amount": ["Enter a number of tokens."]})
        if not amount.is_finite() or amount <= 0:
            return form_error({"amount": ["Enter a number of tokens."]})
        try:
            inv = srt.invest(
                user=request.user,
                project=project,
                amount=amount.quantize(Decimal("0.01")),
            )
        except srt.SRTError as e:
            return form_error({"amount": [str(e)]})
        return Response(
            {
                "reference": inv.reference,
                "detail": f"You've invested {inv.tokens_invested:,.2f} SRT in {project.title}.",
            },
            status=201,
        )

    existing = VentureInvestment.objects.filter(
        partner=request.user, project=project, status__in=("pending", "active")
    )
    if project.status != "approved":
        blocked_reason = "This venture is not open for investment."
    elif project.srt_funding_goal and project.srt_remaining_amount <= 0:
        blocked_reason = "This venture has reached its SRT funding goal."
    else:
        blocked_reason = None
    return Response(
        {
            "project": ProjectCardSerializer(
                project, context={"request": request}
            ).data,
            "srt": _srt_terms(project),
            "financing_type": project.financing_type,
            "account": _account(srt.get_account(request.user)),
            "existing": [_investment_row(request, i) for i in existing],
            "blocked": blocked_reason,
            "token_rate_ngn": srt.TOKEN_RATE_NGN,
        }
    )


@api_view(["GET"])
@permission_classes(PARTNER)
def investments(request):
    qs = VentureInvestment.objects.filter(partner=request.user).select_related(
        "project", "venture"
    )
    _refresh_expected(list(qs.filter(status="active")))
    active = qs.filter(status="active")
    status = request.GET.get("status", "")
    shown = qs.filter(status=status) if status else qs
    rows, page = _page(request, shown, 10)
    return Response(
        {
            "stats": {
                "invested": active.aggregate(t=Sum("tokens_invested"))["t"] or 0,
                "expected": active.aggregate(t=Sum("expected_return"))["t"] or 0,
                "active": active.count(),
                "matured": qs.filter(status="matured").count(),
            },
            "statuses": [
                {"value": v, "label": l} for v, l in VentureInvestment.STATUS_CHOICES
            ],
            "results": [_investment_row(request, i) for i in rows],
            **page,
        }
    )


@api_view(["GET"])
@permission_classes(PARTNER)
def investment_detail(request, reference):
    inv = get_object_or_404(
        VentureInvestment.objects.select_related("project", "venture"),
        reference=reference,
        partner=request.user,
    )
    _refresh_expected([inv])
    tx = SRTTransaction.objects.filter(account=inv.account)
    tx = (
        tx.filter(project=inv.project)
        if inv.project_id
        else tx.filter(venture=inv.venture)
    )
    return Response(
        {
            **_investment_row(request, inv),
            "notes": inv.notes,
            "transactions": [
                _tx_row(t) for t in tx.select_related("project", "venture")[:20]
            ],
            "early_withdrawal": {
                "allowed": inv.status == "active",
                "penalty_rate": srt.EARLY_WITHDRAWAL_PENALTY,
                "reasons": [{"value": v, "label": l} for v, l in REASONS],
            },
        }
    )


REASONS = [
    ("financial_emergency", "Financial emergency"),
    ("better_opportunity", "Found a better opportunity"),
    ("risk_concern", "Concerned about risk"),
    ("personal", "Personal reasons"),
    ("other", "Other"),
]


@api_view(["POST"])
@permission_classes(PARTNER)
def withdraw_investment(request, reference):
    inv = get_object_or_404(
        VentureInvestment, reference=reference, partner=request.user
    )
    errors = {}
    reason = request.data.get("reason")
    if reason not in dict(REASONS):
        errors["reason"] = ["Choose a reason."]
    if not request.data.get("confirm"):
        errors["confirm"] = ["Please confirm you understand the penalty."]
    amount = request.data.get("amount")
    if amount not in (None, ""):
        try:
            amount = Decimal(str(amount))
            if not amount.is_finite() or amount <= 0:
                raise InvalidOperation
        except InvalidOperation:
            errors["amount"] = ["Enter a number of tokens."]
        else:
            if amount > inv.tokens_invested:
                errors["amount"] = [
                    f"You have {inv.tokens_invested:,.2f} SRT in this investment."
                ]
    else:
        amount = None
    if errors:
        return form_error(errors)
    try:
        q = srt.withdraw_early(
            investment=inv,
            amount=amount,
            reason=dict(REASONS)[reason],
            notes=str(request.data.get("notes", ""))[:500],
        )
    except srt.SRTError as e:
        return Response({"detail": str(e)}, status=409)
    return Response(
        {
            "detail": f"{q['returned']:,.2f} SRT is back in your balance "
            f"(penalty {q['penalty']:,.2f} SRT).",
            **q,
        }
    )


# ---------------------------------------------------------------- cashing out


@api_view(["GET", "POST"])
@permission_classes(PARTNER)
def withdraw(request):
    account = srt.get_account(request.user)
    if request.method == "POST":
        form = WithdrawalForm(
            {
                k: request.data.get(k)
                for k in ("tokens", "bank_name", "account_number", "account_name")
            },
            account=account,
        )
        if not form.is_valid():
            return form_error(form)
        try:
            w = srt.request_withdrawal(form, user=request.user)
        except srt.SRTError as e:
            return Response({"detail": str(e)}, status=409)
        return Response(
            {
                "reference": w.reference,
                "detail": f"Withdrawal of {w.tokens:,.2f} SRT requested. You will receive ₦{w.amount_ngn:,.2f}.",
            },
            status=201,
        )

    open_request = TokenWithdrawal.objects.filter(
        partner=request.user, status__in=srt.OPEN_WITHDRAWAL_STATUSES
    ).first()
    return Response(
        {
            "account": _account(account),
            "token_rate_ngn": srt.TOKEN_RATE_NGN,
            "fee_rate": srt.WITHDRAWAL_FEE_RATE,
            "minimum": srt.MIN_WITHDRAWAL_TOKENS,
            "banks": [
                {"group": g, "options": [{"value": v, "label": l} for v, l in opts]}
                for g, opts in TokenWithdrawal.BANK_CHOICES_GROUPED
            ],
            "open_request": _withdrawal_row(open_request) if open_request else None,
        }
    )


@api_view(["GET"])
@permission_classes(PARTNER)
def withdrawals(request):
    mine = TokenWithdrawal.objects.filter(partner=request.user)
    status = request.GET.get("status", "")
    rows, page = _page(request, mine.filter(status=status) if status else mine, 10)
    return Response(
        {
            "stats": {
                "withdrawn": mine.filter(status="completed").aggregate(t=Sum("tokens"))[
                    "t"
                ]
                or 0,
                "pending": mine.filter(status__in=srt.OPEN_WITHDRAWAL_STATUSES).count(),
                "completed": mine.filter(status="completed").count(),
            },
            "statuses": [
                {"value": v, "label": l} for v, l in TokenWithdrawal.STATUS_CHOICES
            ],
            "results": [_withdrawal_row(w) for w in rows],
            **page,
            "exports": {
                "csv": reverse("srt:export_withdrawals_csv"),
                "excel": reverse("srt:export_withdrawals_excel"),
            },
        }
    )


@api_view(["GET"])
@permission_classes(PARTNER)
def withdrawal_detail(request, reference):
    w = get_object_or_404(TokenWithdrawal, reference=reference, partner=request.user)
    return Response(_withdrawal_row(w, full=True))


@api_view(["POST"])
@permission_classes(PARTNER)
def cancel_withdrawal(request, reference):
    w = get_object_or_404(TokenWithdrawal, reference=reference, partner=request.user)
    if not w.cancel():
        return Response(
            {"detail": "Only pending requests can be cancelled."}, status=409
        )
    return Response({"detail": "Withdrawal request cancelled."})
