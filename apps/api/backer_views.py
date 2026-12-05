"""Donor and investor endpoints: checkout, payment initialization, and history."""

from decimal import Decimal, InvalidOperation

from django.db.models import Sum
from django.shortcuts import get_object_or_404
from django.urls import reverse
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.funding.models import Investment, InvestorEscrowBalance
from apps.projects import services
from apps.projects.forms import DonationForm, InvestmentForm
from apps.projects.models import Donation, Project

from .auth_views import form_error
from .serializers import ProjectCardSerializer, media_url

OWN_VENTURE = "You can't invest in your own venture."


def _escrow(user):
    escrow = InvestorEscrowBalance.objects.filter(investor=user).first()
    return escrow.balance_usd if escrow else Decimal("0")


def _project_summary(request, project):
    project.recalculate_funding()
    return ProjectCardSerializer(project, context={"request": request}).data


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def quote(request):
    try:
        amount = Decimal(request.GET.get("amount", "0"))
    except InvalidOperation:
        return Response({"detail": "Enter a valid amount."}, status=400)
    if amount < services.MIN_AMOUNT_USD or amount > Decimal("10000000"):
        return Response(
            {"detail": f"Enter an amount of at least ${services.MIN_AMOUNT_USD}."},
            status=400,
        )
    return Response(services.quote(amount))


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def checkout(request, project_id):
    """Everything the donate/invest page needs for one project."""
    project = get_object_or_404(
        Project.objects.select_related("category", "creator"), id=project_id
    )
    venture = project.is_venture
    blocker = (
        services.investment_blocker(project)
        if venture
        else services.donation_blocker(project)
    )
    if not blocker and venture and project.creator_id == request.user.id:
        blocker = OWN_VENTURE
    data = {
        "mode": "invest" if venture else "donate",
        "blocked": blocker,
        "project": _project_summary(request, project),
        "min_amount_usd": services.MIN_AMOUNT_USD,
        "detail_url": project.get_absolute_url(),
    }
    if venture:
        data.update(
            {
                "financing_type": project.financing_type,
                "equity_offered": project.equity_offered,
                "valuation": project.valuation,
                "interest_rate": project.interest_rate,
                "repayment_period_months": project.repayment_period_months,
                "terms": [
                    {
                        "id": t.id,
                        "equity_offered": t.equity_offered,
                        "minimum_investment": t.minimum_investment,
                        "maximum_investment": t.maximum_investment,
                        "valuation": t.valuation,
                        "deadline": t.deadline,
                    }
                    for t in project.investment_terms.order_by("minimum_investment")
                ],
                "escrow_balance_usd": _escrow(request.user),
            }
        )
    else:
        data["rewards"] = [
            {
                "id": r.id,
                "title": r.title,
                "description": r.description,
                "amount": r.amount,
            }
            for r in project.rewards.order_by("amount")
        ]
    return Response(data)


def _amount_error(amount):
    if amount is None or amount < services.MIN_AMOUNT_USD:
        return {"amount": [f"Enter an amount of at least ${services.MIN_AMOUNT_USD}."]}
    return None


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def donate(request, project_id):
    project = get_object_or_404(Project, id=project_id)
    blocker = services.donation_blocker(project)
    if blocker or project.is_venture:
        return Response(
            {"detail": blocker or "Ventures take investments, not donations."},
            status=409,
        )

    form = DonationForm(
        {
            "amount": request.data.get("amount"),
            "reward": request.data.get("reward") or "",
            "message": request.data.get("message", ""),
            "is_anonymous": bool(request.data.get("is_anonymous")),
        },
        project=project,
    )
    if not form.is_valid():
        return form_error(form)
    cleaned = form.cleaned_data
    errors = _amount_error(cleaned["amount"])
    reward = cleaned.get("reward")
    if not errors and reward and cleaned["amount"] < reward.amount:
        errors = {
            "amount": [
                f"The “{reward.title}” reward needs a donation of at least ${reward.amount}."
            ]
        }
    if errors:
        return form_error(errors)

    try:
        _, url = services.start_donation(
            project=project,
            user=request.user,
            amount=cleaned["amount"],
            reward=reward,
            message=cleaned.get("message"),
            is_anonymous=cleaned.get("is_anonymous", False),
            callback_url=request.build_absolute_uri(
                reverse("projects:donation_callback")
            ),
        )
    except services.PaystackError as e:
        return Response({"detail": str(e)}, status=502)
    return Response({"authorization_url": url})


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def invest(request, project_id):
    project = get_object_or_404(Project, id=project_id)
    blocker = services.investment_blocker(project)
    if blocker:
        return Response({"detail": blocker}, status=409)
    if project.creator_id == request.user.id:
        return Response({"detail": OWN_VENTURE}, status=409)

    form = InvestmentForm(
        {
            "amount": request.data.get("amount"),
            "terms": request.data.get("terms") or "",
        },
        project=project,
    )
    if not form.is_valid():
        return form_error(form)
    amount = form.cleaned_data["amount"]
    terms = form.cleaned_data.get("terms")
    errors = _amount_error(amount)
    if not errors and terms:
        if amount < terms.minimum_investment:
            errors = {
                "amount": [
                    f"These terms need at least ${terms.minimum_investment:,.2f}."
                ]
            }
        elif terms.maximum_investment and amount > terms.maximum_investment:
            errors = {
                "amount": [
                    f"These terms allow at most ${terms.maximum_investment:,.2f}."
                ]
            }
    if errors:
        return form_error(errors)

    try:
        _, url = services.start_investment(
            investment=form.save(commit=False),
            project=project,
            user=request.user,
            callback_url=request.build_absolute_uri(
                reverse("projects:investment_payment_callback")
            ),
        )
    except services.PaystackError as e:
        return Response({"detail": str(e)}, status=502)
    return Response({"authorization_url": url})


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def my_donations(request):
    donations = (
        Donation.objects.filter(donor=request.user, status="completed")
        .select_related("project", "reward")
        .order_by("-created_at")
    )
    items = [
        {
            "id": d.id,
            "amount": d.amount,
            "created_at": d.created_at,
            "is_anonymous": d.is_anonymous,
            "message": d.message,
            "reward": d.reward.title if d.reward else None,
            "project": {
                "title": d.project.title,
                "slug": d.project.slug,
                "image": media_url(request, d.project.image),
                "percent_funded": round(float(d.project.get_percent_funded()), 1),
            },
        }
        for d in donations
    ]
    return Response(
        {
            "results": items,
            "total_usd": donations.aggregate(t=Sum("amount"))["t"] or 0,
            "projects_supported": len({d["project"]["slug"] for d in items}),
        }
    )


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def my_investments(request):
    investments = (
        Investment.objects.filter(
            investor=request.user,
            payment_status__in=("paid", "refund_requested", "refunded"),
        )
        .select_related("project")
        .order_by("-created_at")
    )
    items = [
        {
            "id": i.id,
            "amount": i.amount,
            "equity_percentage": i.equity_percentage,
            "created_at": i.created_at,
            "status": i.status,
            "status_label": i.get_status_display(),
            "can_refund": i.status == "rejected",
            "project": {
                "title": i.project.title,
                "slug": i.project.slug,
                "image": media_url(request, i.project.image),
                "company_name": i.project.company_name,
                "financing_type": i.project.financing_type,
                "percent_funded": round(float(i.project.get_percent_funded()), 1),
            },
        }
        for i in investments
    ]
    live = [
        i
        for i in items
        if i["status"] in ("pending_approval", "approved", "active", "completed")
    ]
    return Response(
        {
            "results": items,
            "summary": {
                "total_invested_usd": sum((i["amount"] for i in live), Decimal("0")),
                "count": len(items),
                "active": sum(
                    1 for i in items if i["status"] in ("approved", "active")
                ),
                "pending": sum(1 for i in items if i["status"] == "pending_approval"),
                "escrow_balance_usd": _escrow(request.user),
            },
        }
    )


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def refund_investment(request, investment_id):
    investment = get_object_or_404(Investment, id=investment_id, investor=request.user)
    try:
        services.request_refund(investment)
    except ValueError as e:
        return Response({"detail": str(e)}, status=409)
    except services.PaystackError as e:
        return Response(
            {"detail": f"{e}. Please contact support if this continues."}, status=502
        )
    return Response(
        {
            "detail": "Refund initiated. You should receive your funds within 5–10 business days."
        }
    )
