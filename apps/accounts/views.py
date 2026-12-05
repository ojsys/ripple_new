"""
Account views for user authentication, registration, and profile management.
"""

import logging

from django.shortcuts import redirect

logger = logging.getLogger(__name__)
import requests
from django.conf import settings
from django.contrib import messages
from django.contrib.auth import login, logout
from django.contrib.auth.decorators import login_required
from django.urls import reverse
from django.utils.http import urlsafe_base64_decode
from django.views.decorators.http import require_GET

from apps.srt.models import PartnerCapitalAccount

from . import services
from .models import (
    CustomUser,
    FounderProfile,
    InvestorProfile,
    PartnerProfile,
    PendingRegistration,
    RegistrationPayment,
)
from .services import PaystackError
from .tokens import email_verification_token


@login_required
def initiate_email_verification(request):
    """
    Initiates the email verification process by sending a verification email to the user.
    Can be triggered from the user's profile view if their email is not verified.
    """
    user = request.user
    if user.email_verified:
        messages.info(request, "Your email is already verified.")
        return redirect("accounts:profile_view")

    if request.method == "POST":
        from .services import send_verification_email

        if send_verification_email(request, user):
            messages.success(
                request, "A new verification link has been sent to your email address."
            )
        else:
            messages.error(
                request, "Failed to send verification email. Please try again later."
            )
    else:
        messages.warning(
            request, "Please confirm your email address to access all features."
        )

    return redirect("accounts:profile_view")


def verify_email(request, uidb64, token):
    """Verify user email from verification link."""
    try:
        uid = urlsafe_base64_decode(uidb64).decode()
        user = CustomUser.objects.get(pk=uid)

        if email_verification_token.check_token(user, token):
            user.is_active = True
            user.email_verified = True
            user.save()

            messages.success(
                request,
                "Your email has been verified successfully! You can now log in.",
            )
            return redirect("accounts:login")
        else:
            messages.error(request, "The verification link is invalid or has expired.")
            return redirect("projects:home")
    except Exception as e:
        messages.error(
            request, "An error occurred during verification. Please try again."
        )
        return redirect("projects:home")


@require_GET
def user_logout(request):
    """Handle user logout."""
    from .impersonation import get_impersonator

    if get_impersonator(request):
        # Logging out while impersonating would end the admin's session too
        messages.info(
            request, 'Use "Switch back" in the red bar to stop viewing as this user.'
        )
        return redirect("accounts:dashboard")
    logout(request)
    return redirect("projects:home")


@login_required
def update_profile_image(request):
    """Handle profile image upload."""
    if request.method == "POST" and request.FILES.get("profile_image"):
        user = request.user
        image = request.FILES["profile_image"]

        # Validate file size (max 5MB)
        if image.size > 5 * 1024 * 1024:
            messages.error(request, "Image file is too large. Maximum size is 5MB.")
            return redirect("accounts:profile_view")

        # Validate file type
        allowed_types = ["image/jpeg", "image/png", "image/gif"]
        if image.content_type not in allowed_types:
            messages.error(
                request, "Invalid file type. Please upload a JPG, PNG, or GIF image."
            )
            return redirect("accounts:profile_view")

        # Delete old image if exists
        if user.profile_image:
            user.profile_image.delete(save=False)

        user.profile_image = image
        user.save()
        messages.success(request, "Profile photo updated successfully!")

    return redirect("accounts:profile_view")


# Registration Payment Views
def initialize_registration_payment(request):
    """Initialize registration payment with Paystack."""
    if request.method == "POST" and "pending_registration_id" in request.session:
        try:
            pending_registration = PendingRegistration.objects.get(
                id=request.session["pending_registration_id"]
            )

            if pending_registration.is_expired():
                pending_registration.delete()
                del request.session["pending_registration_id"]
                messages.error(
                    request,
                    "Registration session expired. Please start registration again.",
                )
                return redirect("accounts:signup")

            if pending_registration.payment_status != "pending":
                messages.error(request, "Registration payment already initiated.")
                return redirect("accounts:registration_payment")

            from django.http import JsonResponse as _JR

            is_ajax = request.headers.get("X-Requested-With") == "XMLHttpRequest"
            try:
                data = services.initialize_registration_payment(
                    pending_registration,
                    request.build_absolute_uri(
                        reverse("accounts:registration_payment_callback")
                    ),
                )
            except PaystackError as err:
                if is_ajax:
                    return _JR({"error": str(err)}, status=400)
                messages.error(request, str(err))
                return redirect("accounts:registration_payment")

            if is_ajax:
                return _JR(
                    {
                        "authorization_url": data["authorization_url"],
                        "access_code": data["access_code"],
                        "reference": pending_registration.paystack_reference,
                    }
                )
            return redirect(data["authorization_url"])

        except PendingRegistration.DoesNotExist:
            messages.error(request, "Invalid registration session.")
            return redirect("accounts:signup")
        except Exception as e:
            messages.error(request, f"Error initializing payment: {str(e)}")
            return redirect("accounts:registration_payment")

    return redirect("accounts:signup")


def registration_payment_callback(request):
    """Handle payment callback from Paystack."""
    reference = request.GET.get("reference")
    logger.info(f"Payment callback received with reference: {reference}")

    if not reference:
        logger.warning("Payment callback received without reference")
        messages.error(request, "Invalid payment reference.")
        return redirect("accounts:signup")

    try:
        pending_registration = PendingRegistration.objects.get(
            paystack_reference=reference
        )

        if pending_registration.is_expired():
            pending_registration.delete()
            messages.error(
                request,
                "Registration session expired. Please start registration again.",
            )
            return redirect("accounts:signup")

        # Verify payment with Paystack
        url = f"https://api.paystack.co/transaction/verify/{reference}"
        headers = {
            "Authorization": f"Bearer {settings.PAYSTACK_SECRET_KEY}",
        }

        response = requests.get(url, headers=headers)

        if response.status_code == 200:
            response_data = response.json()
            logger.info(
                f"Paystack verification response: {response_data.get('status')}, payment status: {response_data.get('data', {}).get('status')}"
            )

            if response_data["status"] and response_data["data"]["status"] == "success":
                pending_registration.payment_status = "successful"
                pending_registration.save()
                logger.info(f"Payment verified for: {pending_registration.email}")

                # Create the actual user account
                user = CustomUser.objects.create(
                    username=pending_registration.email,
                    email=pending_registration.email,
                    first_name=pending_registration.first_name,
                    last_name=pending_registration.last_name,
                    phone_number=pending_registration.phone_number,
                    user_type=pending_registration.user_type,
                    password=pending_registration.password_hash,
                    is_active=True,
                    registration_fee_paid=True,
                    email_verified=True,
                )

                # Create profile based on user type
                if user.user_type == "founder":
                    FounderProfile.objects.create(user=user)
                elif user.user_type == "investor":
                    InvestorProfile.objects.create(user=user)
                elif user.user_type == "partner":
                    # Generate unique partner ID
                    import random

                    partner_id = f"SRT-{random.randint(1000, 9999)}"
                    while PartnerProfile.objects.filter(partner_id=partner_id).exists():
                        partner_id = f"SRT-{random.randint(1000, 9999)}"
                    PartnerProfile.objects.create(user=user, partner_id=partner_id)
                    PartnerCapitalAccount.objects.create(partner=user, token_balance=0)

                # Create registration payment record
                RegistrationPayment.objects.create(
                    user=user,
                    amount_usd=pending_registration.amount_usd,
                    amount_ngn=pending_registration.amount_ngn,
                    paystack_reference=reference,
                    status="successful",
                )

                # Clean up
                pending_registration.delete()

                if "pending_registration_id" in request.session:
                    del request.session["pending_registration_id"]

                login(request, user)
                logger.info(
                    f"User created and logged in after payment: {user.email}, type: {user.user_type}"
                )

                messages.success(
                    request,
                    f"Registration fee paid successfully! Welcome to StartUpRipple, {user.get_full_name()}!",
                )

                return redirect("accounts:dashboard")
            else:
                pending_registration.payment_status = "failed"
                pending_registration.save()
                logger.warning(
                    f"Payment verification failed for {pending_registration.email}: {response_data}"
                )
                messages.error(
                    request, "Payment verification failed. Please try again."
                )
                return redirect("accounts:registration_payment")
        else:
            logger.error(
                f"Paystack API error: {response.status_code} - {response.text}"
            )
            messages.error(request, "Payment verification failed. Please try again.")
            return redirect("accounts:registration_payment")

    except PendingRegistration.DoesNotExist:
        logger.warning(f"PendingRegistration not found for reference: {reference}")
        messages.error(request, "Invalid payment reference.")
        return redirect("accounts:signup")
    except Exception as e:
        logger.error(f"Error processing payment callback: {str(e)}", exc_info=True)
        messages.error(request, f"Error processing payment: {str(e)}")
        return redirect("accounts:registration_payment")
