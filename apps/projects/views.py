import requests
from django.conf import settings
from django.contrib import messages
from django.contrib.auth.decorators import login_required
from django.http import JsonResponse
from django.shortcuts import get_object_or_404, redirect

from apps.cms.models import NewsletterSubscriber
from apps.funding.models import Investment

from . import services as payment_services
from .models import Category, Donation, FundingType, PaymentAttempt, Project


def subscribe_newsletter(request):
    """Handle newsletter subscription."""
    if request.method == "POST":
        email = request.POST.get("email", "").strip()
        if email:
            try:
                NewsletterSubscriber.objects.get_or_create(email=email)
                messages.success(
                    request, "Thank you for subscribing to our newsletter!"
                )
            except Exception:
                messages.error(request, "An error occurred. Please try again.")
        else:
            messages.error(request, "Please enter a valid email address.")
    return redirect("projects:home")


def project_detail_by_id(request, project_id):
    """Redirect legacy numeric URLs to slug-based URLs."""
    project = get_object_or_404(Project, id=project_id)
    return redirect("projects:project_detail", slug=project.slug, permanent=True)


@login_required
def delete_project(request, project_id):
    """Delete a project."""
    project = get_object_or_404(Project, id=project_id, creator=request.user)

    blocker = payment_services.deletion_blocker(project)
    if blocker:
        messages.error(request, blocker)
        return redirect("projects:my_projects")

    if request.method == "POST":
        project.delete()
        messages.success(request, "Project deleted successfully.")
        return redirect("projects:my_projects")
    # Deleting lives at the bottom of the listing editor now.
    return redirect("projects:edit_project", project_id=project.id)


def donation_callback(request):
    """Handle Paystack callback for donations."""
    reference = request.GET.get("reference")

    if not reference:
        messages.error(request, "Invalid payment reference.")
        return redirect("projects:project_list")

    # Find the payment attempt
    try:
        payment_attempt = PaymentAttempt.objects.get(paystack_reference=reference)
    except PaymentAttempt.DoesNotExist:
        # Fallback: check if there's a legacy Donation record
        try:
            donation = Donation.objects.get(paystack_reference=reference)
            if donation.status == "completed":
                messages.success(request, "This donation was already processed.")
                return redirect("projects:project_detail", slug=donation.project.slug)
        except Donation.DoesNotExist:
            pass
        messages.error(request, "Payment reference not found.")
        return redirect("projects:project_list")

    # Verify payment with Paystack
    paystack_secret = getattr(settings, "PAYSTACK_SECRET_KEY", "")
    headers = {"Authorization": f"Bearer {paystack_secret}"}

    try:
        response = requests.get(
            f"https://api.paystack.co/transaction/verify/{reference}",
            headers=headers,
            timeout=30,
        )
    except requests.exceptions.RequestException:
        # Network error during verification - keep as pending so it can be retried
        messages.error(
            request,
            "Could not verify payment. If you were charged, please contact support.",
        )
        return redirect("projects:project_detail", slug=payment_attempt.project.slug)

    if response.status_code == 200:
        result = response.json()
        if result.get("status") and result["data"]["status"] == "success":
            # Payment was successful - create the actual Donation record
            if payment_attempt.status != "success":
                donation = Donation.objects.create(
                    project=payment_attempt.project,
                    donor=payment_attempt.user,
                    amount=payment_attempt.amount,
                    amount_ngn=payment_attempt.amount_ngn,
                    reward=payment_attempt.reward,
                    message=payment_attempt.message,
                    is_anonymous=payment_attempt.is_anonymous,
                    paystack_reference=reference,
                    status="completed",
                )

                # Link the payment attempt to the donation
                payment_attempt.status = "success"
                payment_attempt.donation = donation
                payment_attempt.save()

                # Recalculate project funding from all completed donations
                payment_attempt.project.recalculate_funding()

            messages.success(request, "Thank you for your donation!")
            return redirect(
                "projects:project_detail", slug=payment_attempt.project.slug
            )
        else:
            # Payment failed at Paystack
            payment_attempt.status = "failed"
            payment_attempt.error_message = result["data"].get(
                "gateway_response", "Payment was not successful"
            )
            payment_attempt.save()
            messages.error(
                request, "Payment was not successful. No charges have been applied."
            )
            return redirect(
                "projects:project_detail", slug=payment_attempt.project.slug
            )

    messages.error(
        request,
        "Payment verification failed. If you were charged, please contact support.",
    )
    return redirect("projects:project_detail", slug=payment_attempt.project.slug)


def investment_payment_callback(request):
    """Handle Paystack callback after investor completes payment."""
    reference = request.GET.get("reference")

    if not reference:
        messages.error(request, "Invalid payment reference.")
        return redirect("projects:project_list")

    try:
        investment = Investment.objects.get(paystack_reference=reference)
    except Investment.DoesNotExist:
        messages.error(request, "Investment record not found.")
        return redirect("projects:project_list")

    # Avoid re-processing
    if investment.status != "pending_payment":
        messages.info(request, "This payment has already been processed.")
        return redirect("projects:project_detail", slug=investment.project.slug)

    paystack_secret = getattr(settings, "PAYSTACK_SECRET_KEY", "")
    headers = {"Authorization": f"Bearer {paystack_secret}"}

    try:
        response = requests.get(
            f"https://api.paystack.co/transaction/verify/{reference}",
            headers=headers,
            timeout=30,
        )
    except requests.exceptions.RequestException:
        messages.error(
            request,
            "Could not verify payment. If you were charged, please contact support.",
        )
        return redirect("projects:project_detail", slug=investment.project.slug)

    if response.status_code == 200:
        result = response.json()
        if result.get("status") and result["data"]["status"] == "success":
            investment.status = "pending_approval"
            investment.payment_status = "paid"
            investment.save()
            messages.success(
                request,
                "Payment successful! Your investment is now pending approval from the venture founder. "
                "You will be notified once they respond.",
            )
        else:
            investment.status = "failed"
            investment.save()
            messages.error(
                request, "Payment was not successful. No charges have been applied."
            )
    else:
        messages.error(
            request,
            "Payment verification failed. If you were charged, please contact support.",
        )

    return redirect("projects:project_detail", slug=investment.project.slug)


@login_required
def approve_investment(request, investment_id):
    """Founder approves a pending investment — funds will be released to founder."""
    investment = get_object_or_404(Investment, id=investment_id)
    return _review_investment(request, investment, approve=True)


@login_required
def reject_investment(request, investment_id):
    """Founder rejects a pending investment — funds held in investor's pool."""
    investment = get_object_or_404(Investment, id=investment_id)
    return _review_investment(request, investment, approve=False)


def _review_investment(request, investment, approve):
    if request.method != "POST":
        return redirect("projects:pending_investments")
    try:
        messages.success(
            request,
            payment_services.review_investment(investment, request.user, approve),
        )
    except PermissionError as e:
        messages.error(request, str(e))
        return redirect("projects:project_detail", slug=investment.project.slug)
    except ValueError as e:
        messages.error(request, str(e))
    return redirect("projects:pending_investments")


@login_required
def request_investment_refund(request, investment_id):
    """Investor requests a refund of a rejected investment via Paystack."""
    investment = get_object_or_404(Investment, id=investment_id, investor=request.user)

    if investment.status != "rejected":
        messages.error(request, "Only rejected investments can be refunded.")
        return redirect("projects:my_investments")

    if request.method == "POST":
        try:
            payment_services.request_refund(investment)
        except payment_services.PaystackError as e:
            messages.error(request, f"{e}. Please contact support if this continues.")
        else:
            messages.success(
                request,
                "Refund initiated. You should receive your funds within 5–10 business days.",
            )

    return redirect("projects:my_investments")


@login_required
def create_category(request):
    """Create a new category via AJAX (for founders)."""
    if request.method == "POST" and request.user.user_type == "founder":
        import json

        try:
            data = json.loads(request.body)
            name = data.get("name", "").strip()

            if not name:
                return JsonResponse(
                    {"success": False, "error": "Category name is required"}
                )

            if len(name) > 100:
                return JsonResponse(
                    {
                        "success": False,
                        "error": "Category name must be 100 characters or less",
                    }
                )

            # Check if category already exists (case-insensitive)
            existing = Category.objects.filter(name__iexact=name).first()
            if existing:
                return JsonResponse(
                    {
                        "success": True,
                        "category": {"id": existing.id, "name": existing.name},
                        "message": "Category already exists",
                    }
                )

            # Create new category
            category = Category.objects.create(name=name)
            return JsonResponse(
                {
                    "success": True,
                    "category": {"id": category.id, "name": category.name},
                    "message": "Category created successfully",
                }
            )
        except json.JSONDecodeError:
            return JsonResponse({"success": False, "error": "Invalid request data"})

    return JsonResponse({"success": False, "error": "Invalid request"}, status=400)


def ensure_funding_types_exist():
    """Ensure default funding types exist in the database."""
    default_funding_types = [
        {"name": "Donation", "description": "Charitable donations with no equity"},
        {"name": "Equity", "description": "Investment in exchange for company shares"},
        {"name": "Reward", "description": "Contribution in exchange for rewards/perks"},
        {"name": "Debt", "description": "Loan-based funding with interest"},
    ]

    for ft_data in default_funding_types:
        FundingType.objects.get_or_create(
            name=ft_data["name"], defaults={"description": ft_data["description"]}
        )
