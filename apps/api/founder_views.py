"""Founder endpoints (listings, updates, investment review, withdrawals) and the role-aware dashboard."""

import json
from decimal import Decimal

from django.db import transaction
from django.db.models import Count, Q, Sum
from django.shortcuts import get_object_or_404
from django.urls import reverse
from django.utils import timezone
from rest_framework.decorators import api_view, parser_classes, permission_classes
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import BasePermission, IsAuthenticated
from rest_framework.response import Response

from apps.core.sanitize import clean_html
from apps.funding import services as withdrawal_services
from apps.funding.forms import FounderWithdrawalForm
from apps.funding.models import FounderWithdrawalRequest, Investment
from apps.funding.paystack_transfer import (
    fetch_banks,
    resolve_account,
    sync_withdrawal_status,
)
from apps.projects import services
from apps.projects.forms import ProjectForm, RewardForm, UpdateForm
from apps.projects.models import Category, Donation, FundingType, Project, Reward
from apps.projects.views import ensure_funding_types_exist

from .auth_views import form_error
from .serializers import ProjectCardSerializer, media_url


class IsFounder(BasePermission):
    message = "Only founders can do this."

    def has_permission(self, request, view):
        return bool(
            request.user.is_authenticated and request.user.user_type == "founder"
        )


FOUNDER = [IsAuthenticated, IsFounder]


def _num(value):
    return float(value or 0)


# ---------------------------------------------------------------- dashboard


def _listing_row(request, p):
    venture = p.is_venture
    pending = getattr(p, "pending_count", None)
    row = {
        "id": p.id,
        "slug": p.slug,
        "title": p.title,
        "image": media_url(request, p.image),
        "listing_type": p.listing_type,
        "status": p.status,
        "status_label": p.get_status_display(),
        "admin_notes": p.admin_notes if p.status == "rejected" else "",
        "funding_goal": p.funding_goal,
        "total_raised": p.get_total_raised(),
        "percent_funded": round(float(p.get_percent_funded()), 1),
        "deadline": p.deadline,
        "days_remaining": p.days_remaining,
        "is_live": p.status == "approved" and p.deadline >= timezone.now(),
        "company_name": p.company_name,
        "financing_type": p.financing_type,
        "srt_raised_usd": p.srt_raised_usd if venture else 0,
        "pending_investments": pending or 0,
        "available_usd": None,
    }
    if venture and p.status == "approved":
        row["available_usd"] = FounderWithdrawalRequest.get_available_amount(p)
    return row


def _founder_listings(founder):
    listings = list(
        Project.objects.filter(creator=founder)
        .annotate(
            pending_count=Count(
                "investments", filter=Q(investments__status="pending_approval")
            )
        )
        .order_by("-created_at")
    )
    for p in listings:
        p.recalculate_funding()
    return listings


def _founder_dashboard(request):
    user = request.user
    listings = _founder_listings(user)
    rows = [_listing_row(request, p) for p in listings]
    lms = None
    try:
        from apps.lms.models import LMSEnrollment
        from apps.lms.services import can_access

        enrollment = (
            LMSEnrollment.objects.filter(user=user, is_active=True)
            .select_related("course")
            .first()
        )
        if enrollment and can_access(user):
            lms = {
                "course": enrollment.course.title,
                "progress": enrollment.total_progress_percent(),
                "url": reverse("lms:lms_dashboard"),
            }
    except Exception:  # LMS is optional; never break the dashboard over it
        lms = None
    withdrawn = FounderWithdrawalRequest.objects.filter(
        founder=user, status="completed"
    ).aggregate(t=Sum("amount_usd"))["t"] or Decimal("0")
    return {
        "role": "founder",
        "stats": {
            "listings": len(rows),
            "live": sum(1 for r in rows if r["is_live"]),
            "donations_usd": sum(
                (p.amount_raised for p in listings if p.is_project), Decimal("0")
            ),
            "investment_usd": sum(
                (
                    p.total_investment_raised + p.srt_raised_usd
                    for p in listings
                    if p.is_venture
                ),
                Decimal("0"),
            ),
            "available_usd": sum(
                (r["available_usd"] or Decimal("0") for r in rows), Decimal("0")
            ),
            "withdrawn_usd": withdrawn,
            "pending_investments": sum(r["pending_investments"] for r in rows),
            "pending_review": sum(1 for r in rows if r["status"] == "pending"),
        },
        "listings": rows[:6],
        "lms": lms,
    }


def _backer_dashboard(request):
    user = request.user
    recommended = (
        Project.objects.filter(status="approved", deadline__gte=timezone.now())
        .exclude(creator=user)
        .select_related("category", "creator")
        .order_by("-is_featured", "-created_at")
    )
    if user.user_type == "investor":
        recommended = recommended.filter(listing_type="venture")
        investments = Investment.objects.filter(
            investor=user, payment_status="paid"
        ).select_related("project")
        live = investments.filter(
            status__in=("pending_approval", "approved", "active", "completed")
        )
        stats = {
            "count": investments.count(),
            "total_usd": live.aggregate(t=Sum("amount"))["t"] or 0,
            "active": investments.filter(status__in=("approved", "active")).count(),
            "pending": investments.filter(status="pending_approval").count(),
        }
        recent = [
            {
                "id": i.id,
                "title": i.project.title,
                "slug": i.project.slug,
                "amount": i.amount,
                "status_label": i.get_status_display(),
                "status": i.status,
                "created_at": i.created_at,
            }
            for i in investments.order_by("-created_at")[:5]
        ]
    else:
        recommended = recommended.filter(listing_type="project")
        donations = Donation.objects.filter(
            donor=user, status="completed"
        ).select_related("project")
        stats = {
            "count": donations.count(),
            "total_usd": donations.aggregate(t=Sum("amount"))["t"] or 0,
            "projects": donations.values("project").distinct().count(),
        }
        recent = [
            {
                "id": d.id,
                "title": d.project.title,
                "slug": d.project.slug,
                "amount": d.amount,
                "status_label": "Completed",
                "status": "completed",
                "created_at": d.created_at,
            }
            for d in donations.order_by("-created_at")[:5]
        ]
    return {
        "role": user.user_type,
        "stats": stats,
        "recent": recent,
        "recommended": ProjectCardSerializer(
            recommended[:3], many=True, context={"request": request}
        ).data,
    }


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def dashboard(request):
    user = request.user
    if user.user_type == "partner":
        return Response({"redirect": reverse("srt:dashboard")})
    data = (
        _founder_dashboard(request)
        if user.user_type == "founder"
        else _backer_dashboard(request)
    )
    data["first_name"] = user.first_name or user.username
    data["is_srt_partner"] = bool(getattr(user, "is_srt_partner", False))
    return Response(data)


# ---------------------------------------------------------------- listings


@api_view(["GET"])
@permission_classes(FOUNDER)
def listings(request):
    rows = []
    for p in _founder_listings(request.user):
        row = _listing_row(request, p)
        row["delete_blocked"] = services.deletion_blocker(p)
        rows.append(row)
    return Response({"results": rows})


@api_view(["GET"])
@permission_classes(FOUNDER)
def listing_options(request):
    ensure_funding_types_exist()
    return Response(
        {
            "categories": list(Category.objects.order_by("name").values("id", "name")),
            "funding_types": [
                {"id": f.id, "name": f.name, "description": f.description}
                for f in FundingType.objects.order_by("id")
            ],
        }
    )


@api_view(["POST"])
@permission_classes(FOUNDER)
def create_category(request):
    name = (request.data.get("name") or "").strip()
    if not name:
        return form_error({"name": ["Enter a category name."]})
    if len(name) > 100:
        return form_error({"name": ["Keep it under 100 characters."]})
    category = Category.objects.filter(
        name__iexact=name
    ).first() or Category.objects.create(name=name)
    return Response({"id": category.id, "name": category.name})


EDITABLE = [
    "listing_type",
    "title",
    "short_description",
    "description",
    "category",
    "funding_type",
    "funding_goal",
    "deadline",
    "location",
    "video_url",
    "company_name",
    "financing_type",
    "equity_offered",
    "valuation",
    "interest_rate",
    "repayment_period_months",
    "use_of_funds",
    "srt_enabled",
    "srt_funding_goal",
    "expected_return_rate",
    "investment_duration_months",
    "minimum_investment",
    "maximum_investment",
]


def _editable_payload(request, p):
    data = {f: getattr(p, f) for f in EDITABLE if f not in ("category", "funding_type")}
    data.update(
        {
            "id": p.id,
            "slug": p.slug,
            "status": p.status,
            "status_label": p.get_status_display(),
            "admin_notes": p.admin_notes,
            "category": p.category_id,
            "funding_type": p.funding_type_id,
            "image": media_url(request, p.image),
            "rewards": [
                {
                    "id": r.id,
                    "title": r.title,
                    "description": r.description,
                    "amount": r.amount,
                }
                for r in p.rewards.order_by("amount")
            ],
            "delete_blocked": services.deletion_blocker(p),
            "detail_url": p.get_absolute_url(),
        }
    )
    return data


def _form_data(request):
    """Translate the SPA's multipart/JSON body into what ProjectForm expects."""
    data = {}
    for field in EDITABLE:
        value = request.data.get(field)
        if value is None:
            continue
        if field == "srt_enabled":
            if str(value).lower() in ("true", "1", "on"):
                data[field] = "on"
            continue
        data[field] = value
    return data


def _parse_rewards(request):
    raw = request.data.get("rewards")
    if raw in (None, ""):
        return []
    try:
        rewards = json.loads(raw) if isinstance(raw, str) else raw
    except ValueError:
        return None
    return rewards if isinstance(rewards, list) else None


def _save_listing(request, project=None):
    # Read before validation: ModelForm.is_valid() copies the submitted values onto the instance.
    original_type = project.listing_type if project else None
    form = ProjectForm(_form_data(request), request.FILES, instance=project)
    rewards = _parse_rewards(request)
    errors = {} if form.is_valid() else {k: list(v) for k, v in form.errors.items()}
    if rewards is None:
        errors["rewards"] = ["Rewards could not be read."]
        rewards = []

    listing_type = (
        form.cleaned_data.get("listing_type") if hasattr(form, "cleaned_data") else None
    )
    if (
        project
        and listing_type
        and listing_type != original_type
        and services.deletion_blocker(project)
    ):
        errors["listing_type"] = [
            "This listing has already received money, so its type can’t change."
        ]
    reward_forms, reward_errors = [], []
    if listing_type == "project":
        existing = {r.id: r for r in project.rewards.all()} if project else {}
        for item in rewards:
            rid = item.get("id")
            if rid and rid not in existing:
                errors["rewards"] = ["A reward does not belong to this listing."]
                break
            rf = RewardForm(
                {k: item.get(k) for k in ("title", "description", "amount")},
                instance=existing.get(rid),
            )
            reward_forms.append(rf)
            reward_errors.append(
                {} if rf.is_valid() else {k: list(v) for k, v in rf.errors.items()}
            )
        if any(reward_errors):
            errors["reward_items"] = reward_errors
    if errors:
        return None, form_error(errors)

    with transaction.atomic():
        listing = form.save(commit=False)
        listing.description = clean_html(listing.description)
        if project is None:
            listing.creator = request.user
            listing.status = "pending"
        listing.save()
        if listing.is_project:
            keep = []
            for rf in reward_forms:
                reward = rf.save(commit=False)
                reward.project = listing
                reward.save()
                keep.append(reward.id)
            # Donations keep their history: Reward FKs are SET_NULL.
            listing.rewards.exclude(id__in=keep).delete()
    return listing, None


@api_view(["POST"])
@permission_classes(FOUNDER)
@parser_classes([MultiPartParser, FormParser, JSONParser])
def create_listing(request):
    listing, error = _save_listing(request)
    if error:
        return error
    return Response(
        {
            "id": listing.id,
            "detail": f'Your {"venture" if listing.is_venture else "project"} has been submitted for review!',
        },
        status=201,
    )


@api_view(["GET", "PATCH", "DELETE"])
@permission_classes(FOUNDER)
@parser_classes([MultiPartParser, FormParser, JSONParser])
def listing(request, project_id):
    project = get_object_or_404(Project, id=project_id, creator=request.user)
    if request.method == "GET":
        return Response(_editable_payload(request, project))
    if request.method == "DELETE":
        blocker = services.deletion_blocker(project)
        if blocker:
            return Response({"detail": blocker}, status=409)
        project.delete()
        return Response({"detail": "Listing deleted."})
    listing, error = _save_listing(request, project)
    if error:
        return error
    return Response(
        {"id": listing.id, "slug": listing.slug, "detail": "Changes saved."}
    )


@api_view(["POST"])
@permission_classes(FOUNDER)
def add_update(request, project_id):
    project = get_object_or_404(Project, id=project_id, creator=request.user)
    form = UpdateForm(
        {"title": request.data.get("title"), "content": request.data.get("content")}
    )
    if not form.is_valid():
        return form_error(form)
    content = clean_html(form.cleaned_data["content"])
    if not content.strip():
        return form_error({"content": ["Write something for your backers."]})
    update = form.save(commit=False)
    update.project = project
    update.content = content
    update.save()
    return Response(
        {
            "id": update.id,
            "detail": "Update posted.",
            "detail_url": project.get_absolute_url(),
        },
        status=201,
    )


@api_view(["GET"])
@permission_classes(FOUNDER)
def update_context(request, project_id):
    project = get_object_or_404(Project, id=project_id, creator=request.user)
    return Response(
        {
            "project": ProjectCardSerializer(
                project, context={"request": request}
            ).data,
            "updates": [
                {"id": u.id, "title": u.title, "created_at": u.created_at}
                for u in project.updates.order_by("-created_at")[:10]
            ],
        }
    )


# ---------------------------------------------------------------- investment review


@api_view(["GET"])
@permission_classes(FOUNDER)
def pending_investments(request):
    pending = (
        Investment.objects.filter(
            project__creator=request.user,
            project__listing_type="venture",
            status="pending_approval",
        )
        .select_related("investor", "project", "terms")
        .order_by("-created_at")
    )
    return Response(
        {
            "results": [
                {
                    "id": i.id,
                    "amount": i.amount,
                    "equity_percentage": i.equity_percentage,
                    "created_at": i.created_at,
                    "investor": {
                        "name": i.investor.get_full_name() or i.investor.username,
                        "avatar": media_url(request, i.investor.profile_image),
                    },
                    "project": {
                        "id": i.project.id,
                        "title": i.project.title,
                        "slug": i.project.slug,
                        "financing_type": i.project.financing_type,
                    },
                    "terms": (
                        {
                            "equity_offered": i.terms.equity_offered,
                            "valuation": i.terms.valuation,
                        }
                        if i.terms
                        else None
                    ),
                }
                for i in pending
            ]
        }
    )


@api_view(["POST"])
@permission_classes(FOUNDER)
def review_investment(request, investment_id):
    investment = get_object_or_404(
        Investment.objects.select_related("project"), id=investment_id
    )
    decision = request.data.get("decision")
    if decision not in ("approve", "reject"):
        return Response({"detail": "Choose approve or reject."}, status=400)
    try:
        message = services.review_investment(
            investment, request.user, decision == "approve"
        )
    except PermissionError:
        return Response({"detail": "Not found."}, status=404)
    except ValueError as e:
        return Response({"detail": str(e)}, status=409)
    return Response({"detail": message})


# ---------------------------------------------------------------- withdrawals


def _withdrawal_row(w, full=False):
    row = {
        "reference": w.reference,
        "status": w.status,
        "status_label": w.get_status_display(),
        "amount_usd": w.amount_usd,
        "fee_usd": w.fee_usd,
        "fee_percent": w.fee_percent_display,
        "net_usd": w.net_amount_usd,
        "amount_ngn": w.amount_ngn,
        "project": {"id": w.project_id, "title": w.project.title},
        "created_at": w.created_at,
        "completed_at": w.completed_at,
    }
    if full:
        row.update(
            {
                "bank_name": w.bank_name,
                "account_name": w.account_name,
                "account_number": (
                    f"••••••{w.account_number[-4:]}" if w.account_number else ""
                ),
                "notes": w.notes,
                "admin_notes": w.admin_notes,
                "is_legacy_fee": w.is_legacy_fee,
                "processed_at": w.processed_at,
                "transfer_initiated_at": w.transfer_initiated_at,
                "can_cancel": w.status == "pending",
            }
        )
    return row


@api_view(["GET"])
@permission_classes(FOUNDER)
def withdrawals(request):
    mine = FounderWithdrawalRequest.objects.filter(founder=request.user).select_related(
        "project"
    )
    status = request.GET.get("status", "")
    shown = mine.filter(status=status) if status else mine
    ventures = []
    for p in withdrawal_services.withdrawable_ventures(request.user):
        summary = withdrawal_services.balance_summary(p)
        ventures.append(
            {
                "id": p.id,
                "title": p.title,
                "slug": p.slug,
                "raised_usd": summary["raised_usd"],
                "available_usd": summary["available_usd"],
                "awaiting_approval_usd": summary["awaiting_approval_usd"],
            }
        )
    return Response(
        {
            "stats": {
                "withdrawn_usd": mine.filter(status="completed").aggregate(
                    t=Sum("amount_usd")
                )["t"]
                or 0,
                "in_progress": mine.filter(
                    status__in=("pending", "approved", "processing")
                ).count(),
                "completed": mine.filter(status="completed").count(),
            },
            "ventures": ventures,
            "status_choices": [
                {"value": v, "label": l}
                for v, l in FounderWithdrawalRequest.STATUS_CHOICES
            ],
            "results": [
                _withdrawal_row(w) for w in shown.order_by("-created_at")[:100]
            ],
        }
    )


def _withdrawable(request, project_id):
    return get_object_or_404(
        withdrawal_services.withdrawable_ventures(request.user), id=project_id
    )


@api_view(["GET", "POST"])
@permission_classes(FOUNDER)
def new_withdrawal(request, project_id):
    project = _withdrawable(request, project_id)
    banks = fetch_banks()
    if request.method == "GET":
        in_flight = FounderWithdrawalRequest.objects.filter(
            project=project, status__in=("pending", "approved", "processing")
        ).select_related("project")
        return Response(
            {
                "project": {
                    "id": project.id,
                    "title": project.title,
                    "slug": project.slug,
                    "company_name": project.company_name,
                },
                "balance": withdrawal_services.balance_summary(project),
                "banks": [{"code": c, "name": n} for c, n in banks],
                "in_flight": [_withdrawal_row(w) for w in in_flight],
            }
        )

    if not banks:
        return Response(
            {
                "detail": "We couldn't load the bank list from Paystack. Please try again in a few minutes."
            },
            status=502,
        )
    form = FounderWithdrawalForm(
        {
            "amount_usd": request.data.get("amount_usd"),
            "bank_name": request.data.get("bank_code"),
            "account_number": request.data.get("account_number"),
            "account_name": request.data.get("account_name"),
            "notes": request.data.get("notes", ""),
        },
        project=project,
        banks=banks,
    )
    if not form.is_valid():
        errors = {
            ("bank_code" if k == "bank_name" else k): list(v)
            for k, v in form.errors.items()
        }
        return form_error(errors)
    withdrawal = withdrawal_services.submit_withdrawal(
        form, project=project, founder=request.user, banks=banks
    )
    return Response(
        {
            "reference": withdrawal.reference,
            "detail": withdrawal_services.success_message(withdrawal),
        },
        status=201,
    )


@api_view(["POST"])
@permission_classes(FOUNDER)
def resolve_bank_account(request):
    number = "".join(
        ch for ch in str(request.data.get("account_number", "")) if ch.isdigit()
    )
    code = str(request.data.get("bank_code", ""))
    if len(number) != 10 or not code:
        return Response(
            {"detail": "Enter a 10-digit account number and choose a bank."}, status=400
        )
    name, error = resolve_account(number, code)
    if not name:
        return Response(
            {"detail": error or "We couldn't verify that account."}, status=422
        )
    return Response({"account_name": name})


@api_view(["GET"])
@permission_classes(FOUNDER)
def withdrawal_detail(request, reference):
    w = get_object_or_404(
        FounderWithdrawalRequest.objects.select_related("project"),
        reference=reference,
        founder=request.user,
    )
    if w.status == "processing":
        # No webhook reaches this app, so check Paystack while the founder is looking.
        sync_withdrawal_status(w)
        w.refresh_from_db()
    return Response(_withdrawal_row(w, full=True))


@api_view(["POST"])
@permission_classes(FOUNDER)
def cancel_withdrawal(request, reference):
    w = get_object_or_404(
        FounderWithdrawalRequest, reference=reference, founder=request.user
    )
    if not w.cancel():
        return Response(
            {"detail": "Only pending requests can be cancelled."}, status=409
        )
    return Response({"detail": "Withdrawal request cancelled."})
