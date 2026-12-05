"""
Account business logic shared by the legacy Django views and the JSON API (apps.api).
"""

import logging
import uuid
from datetime import timedelta

from django.contrib.auth.hashers import make_password
from django.utils import timezone

from apps.payments.paystack import (  # noqa: F401 (re-exported)
    PaystackError,
    initialize_transaction,
)
from apps.srt.models import PartnerCapitalAccount

from .models import CustomUser, DonorProfile, PartnerProfile, PendingRegistration

logger = logging.getLogger(__name__)

FREE_USER_TYPES = ("partner", "donor")
PAID_USER_TYPES = ("founder", "investor")


def registration_fees():
    """USD/NGN registration fee per account type (0 for free types)."""
    fees = {}
    for t, _ in CustomUser.USER_TYPES:
        probe = PendingRegistration(user_type=t)
        fees[t] = {
            "usd": probe.get_registration_fee(),
            "ngn": probe.get_registration_fee_ngn(),
        }
    return fees


def create_free_account(cleaned_data):
    """Create an active partner or donor account (no registration fee). Returns the user."""
    user_type = cleaned_data["user_type"]
    assert user_type in FREE_USER_TYPES, user_type

    user = CustomUser.objects.create(
        username=cleaned_data["email"],
        email=cleaned_data["email"],
        first_name=cleaned_data["first_name"],
        last_name=cleaned_data["last_name"],
        phone_number=cleaned_data["phone_number"],
        user_type=user_type,
        is_active=True,
        registration_fee_paid=True,  # No fee required for partners and donors
    )
    user.set_password(cleaned_data["password"])
    user.save()

    if user_type == "partner":
        PartnerProfile.objects.create(
            user=user,
            partner_id=f"SRT-{uuid.uuid4().hex[:8].upper()}",
            accreditation_status="pending",
        )
        PartnerCapitalAccount.objects.create(partner=user, token_balance=0)
    else:
        DonorProfile.objects.create(user=user)

    logger.info(f"{user_type} account created: {user.email}")
    return user


def start_pending_registration(cleaned_data):
    """
    Founders and investors pay a fee before their account exists. Reuse a live pending
    registration for the email, otherwise create one valid for 24 hours.
    """
    existing = PendingRegistration.objects.filter(email=cleaned_data["email"]).first()
    if existing:
        if not existing.is_expired():
            return existing
        existing.delete()

    pending = PendingRegistration(
        first_name=cleaned_data["first_name"],
        last_name=cleaned_data["last_name"],
        email=cleaned_data["email"],
        phone_number=cleaned_data["phone_number"],
        user_type=cleaned_data["user_type"],
        password_hash=make_password(cleaned_data["password"]),
        paystack_reference=f"reg_{uuid.uuid4().hex[:12]}",
        expires_at=timezone.now() + timedelta(hours=24),
    )
    pending.amount_usd = pending.get_registration_fee()
    pending.amount_ngn = pending.get_registration_fee_ngn()
    pending.save()
    return pending


def initialize_registration_payment(pending, callback_url):
    """
    Start a Paystack transaction for a pending registration with a fresh reference.
    Returns the Paystack `data` dict (authorization_url, access_code, reference).
    """
    pending.paystack_reference = f"reg_{uuid.uuid4().hex[:12]}"
    pending.save(update_fields=["paystack_reference"])
    return initialize_transaction(
        email=pending.email,
        amount_kobo=int(pending.amount_ngn * 100),
        reference=pending.paystack_reference,
        callback_url=callback_url,
        metadata={
            "pending_registration_id": pending.id,
            "payment_type": "registration_fee",
            "user_type": pending.user_type,
        },
    )


def send_verification_email(request, user):
    """Email the user a link to verify their address. Returns True if the email was sent."""
    from django.conf import settings
    from django.contrib.sites.shortcuts import get_current_site
    from django.core.mail import EmailMultiAlternatives
    from django.template.loader import render_to_string
    from django.urls import reverse
    from django.utils.encoding import force_bytes
    from django.utils.http import urlsafe_base64_encode

    from .tokens import email_verification_token

    context = {
        "user": user,
        "domain": get_current_site(request).domain,
        "uid": urlsafe_base64_encode(force_bytes(user.pk)),
        "token": email_verification_token.make_token(user),
        "protocol": "https" if request.is_secure() else "http",
    }
    verify_url = (
        f"{context['protocol']}://{context['domain']}"
        f"{reverse('accounts:verify_email', kwargs={'uidb64': context['uid'], 'token': context['token']})}"
    )
    text = (
        f"Hi {user.first_name or user.username},\n\nPlease verify your email address by visiting this link:\n"
        f"{verify_url}\n\nThis link will expire in 24 hours.\n\nThanks,\nThe StartUpRipple Team\n"
    )
    email = EmailMultiAlternatives(
        "Verify Your StartUpRipple Email",
        text,
        settings.DEFAULT_FROM_EMAIL,
        [user.email],
    )
    email.attach_alternative(
        render_to_string("registration/account_activation_email.html", context),
        "text/html",
    )
    try:
        return bool(email.send())
    except Exception:
        import logging

        logging.getLogger(__name__).exception(
            "Verification email to user %s failed", user.pk
        )
        return False
