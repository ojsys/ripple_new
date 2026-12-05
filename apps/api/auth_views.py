"""Authentication and onboarding endpoints for the React frontend."""

import logging

from django.contrib.auth import authenticate, get_user_model, login, password_validation
from django.contrib.auth.forms import PasswordResetForm, SetPasswordForm
from django.contrib.auth.tokens import default_token_generator
from django.core.exceptions import ValidationError
from django.urls import reverse
from django.utils.http import url_has_allowed_host_and_scheme, urlsafe_base64_decode
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response

from apps.accounts.forms import (
    BaseProfileForm,
    FounderProfileForm,
    InvestorProfileForm,
    SignUpForm,
)
from apps.accounts.models import FounderProfile, InvestorProfile, PendingRegistration
from apps.accounts.services import (
    FREE_USER_TYPES,
    PaystackError,
    create_free_account,
    initialize_registration_payment,
    registration_fees,
    start_pending_registration,
)

from .serializers import media_url
from .utils import enforce_csrf

logger = logging.getLogger(__name__)
User = get_user_model()


def form_error(form_or_errors, detail="Please correct the errors below.", status=400):
    errors = (
        form_or_errors.errors if hasattr(form_or_errors, "errors") else form_or_errors
    )
    errors = {k: [str(m) for m in v] for k, v in errors.items()}
    non_field = errors.pop("__all__", None)
    return Response(
        {"detail": non_field[0] if non_field else detail, "errors": errors},
        status=status,
    )


def safe_next(request, url):
    if url and url_has_allowed_host_and_scheme(
        url, allowed_hosts={request.get_host()}, require_https=request.is_secure()
    ):
        return url
    return None


# ------------------------------------------------------------------ login


@api_view(["POST"])
@permission_classes([AllowAny])
@enforce_csrf
def login_view(request):
    identifier = str(request.data.get("identifier", "")).strip()
    password = str(request.data.get("password", ""))
    if not identifier or not password:
        return form_error({"__all__": ["Enter your email and password."]})

    # CustomUser logs in by email (USERNAME_FIELD). Match it case-insensitively, and also
    # accept a username for older accounts whose username differs from their email.
    match = (
        User.objects.filter(email__iexact=identifier).only("email").first()
        or User.objects.filter(username=identifier).only("email").first()
    )
    email = match.email if match else identifier

    user = authenticate(request, username=email, password=password)
    if user is None:
        return form_error(
            {"__all__": ["That email and password combination is not correct."]},
            status=400,
        )

    login(request, user)
    redirect_to = safe_next(request, request.data.get("next"))
    if not redirect_to:
        redirect_to = reverse("projects:home")
        if user.user_type == "founder":
            from apps.lms.models import LMSEnrollment
            from apps.lms.services import can_access

            if LMSEnrollment.objects.filter(
                user=user, is_active=True
            ).exists() and can_access(user):
                redirect_to = reverse("lms:lms_dashboard")
    return Response({"redirect": redirect_to})


# ------------------------------------------------------------------ signup


@api_view(["GET"])
@permission_classes([AllowAny])
def signup_options(request):
    return Response({"fees": registration_fees()})


@api_view(["POST"])
@permission_classes([AllowAny])
@enforce_csrf
def signup_view(request):
    user_type = request.data.get("user_type")
    if user_type not in dict(User.USER_TYPES):
        return form_error({"user_type": ["Choose an account type."]})

    form = SignUpForm({**dict(request.data.items()), "user_type": user_type})
    if not form.is_valid():
        return form_error(form)
    cleaned = form.cleaned_data
    try:
        password_validation.validate_password(
            cleaned["password"],
            User(
                email=cleaned["email"],
                first_name=cleaned["first_name"],
                last_name=cleaned["last_name"],
            ),
        )
    except ValidationError as e:
        return form_error({"password": e.messages})

    if user_type in FREE_USER_TYPES:
        user = create_free_account(cleaned)
        login(request, user)
        from django.contrib import messages

        messages.success(
            request,
            f"Welcome to StartUpRipple, {user.first_name}! Your account has been created.",
        )
        return Response(
            {
                "redirect": (
                    reverse("srt:dashboard")
                    if user_type == "partner"
                    else reverse("projects:project_list")
                )
            }
        )

    pending = start_pending_registration(cleaned)
    request.session["pending_registration_id"] = pending.id
    return Response({"redirect": reverse("accounts:registration_payment")})


# ------------------------------------------------------------------ registration fee


def _pending_from_session(request):
    pid = request.session.get("pending_registration_id")
    pending = PendingRegistration.objects.filter(id=pid).first() if pid else None
    if pending and pending.is_expired():
        pending.delete()
        request.session.pop("pending_registration_id", None)
        return None, "expired"
    return pending, None if pending else "missing"


@api_view(["GET"])
@permission_classes([AllowAny])
def registration_payment(request):
    pending, problem = _pending_from_session(request)
    if not pending:
        return Response(
            {"code": problem, "detail": "No pending registration. Please start again."},
            status=404,
        )
    return Response(
        {
            "first_name": pending.first_name,
            "email": pending.email,
            "user_type": pending.user_type,
            "user_type_label": pending.get_user_type_display(),
            "fee_usd": pending.amount_usd,
            "fee_ngn": pending.amount_ngn,
            "expires_at": pending.expires_at,
            "status": pending.payment_status,
        }
    )


@api_view(["POST"])
@permission_classes([AllowAny])
@enforce_csrf
def registration_payment_initialize(request):
    pending, problem = _pending_from_session(request)
    if not pending:
        return Response(
            {"code": problem, "detail": "No pending registration. Please start again."},
            status=404,
        )
    if pending.payment_status == "successful":
        return Response(
            {"detail": "This registration is already paid. Please log in."}, status=409
        )
    if pending.payment_status == "failed":
        # A failed verification shouldn't lock the user out until the registration expires.
        pending.payment_status = "pending"
        pending.save(update_fields=["payment_status"])
    try:
        data = initialize_registration_payment(
            pending,
            request.build_absolute_uri(
                reverse("accounts:registration_payment_callback")
            ),
        )
    except PaystackError as e:
        return Response({"detail": str(e)}, status=502)
    except Exception:
        logger.exception("Registration payment initialization failed")
        return Response(
            {"detail": "Could not reach the payment service. Please try again."},
            status=502,
        )
    return Response({"authorization_url": data["authorization_url"]})


# ------------------------------------------------------------------ password reset


@api_view(["POST"])
@permission_classes([AllowAny])
@enforce_csrf
def password_reset(request):
    form = PasswordResetForm({"email": request.data.get("email", "")})
    if not form.is_valid():
        return form_error(form)
    form.save(
        request=request,
        use_https=request.is_secure(),
        subject_template_name="registration/password_reset_subject.txt",
        email_template_name="registration/password_reset_email.txt",
        html_email_template_name="registration/password_reset_email.html",
    )
    # Same response whether or not the account exists, so emails can't be enumerated.
    return Response(
        {"detail": "If an account exists for that email, a reset link is on its way."}
    )


def _user_for_reset(uidb64, token):
    try:
        user = User.objects.get(pk=urlsafe_base64_decode(uidb64).decode())
    except (TypeError, ValueError, OverflowError, User.DoesNotExist):
        return None
    return user if default_token_generator.check_token(user, token) else None


@api_view(["GET", "POST"])
@permission_classes([AllowAny])
@enforce_csrf
def password_reset_confirm(request, uidb64, token):
    user = _user_for_reset(uidb64, token)
    if user is None:
        return Response(
            {
                "detail": "This reset link is invalid or has already been used.",
                "code": "invalid_link",
            },
            status=400,
        )
    if request.method == "GET":
        return Response({"valid": True})
    form = SetPasswordForm(
        user,
        {
            "new_password1": request.data.get("new_password1", ""),
            "new_password2": request.data.get("new_password2", ""),
        },
    )
    if not form.is_valid():
        return form_error(form)
    form.save()
    return Response({"redirect": reverse("accounts:password_reset_complete")})


# ------------------------------------------------------------------ complete profile


def _profile_instance(user):
    if user.user_type == "founder":
        return FounderProfile.objects.filter(user=user).first(), FounderProfileForm
    if user.user_type == "investor":
        return InvestorProfile.objects.filter(user=user).first(), InvestorProfileForm
    return None, None


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
def complete_profile(request):
    user = request.user
    instance, form_class = _profile_instance(user)

    if request.method == "GET":
        profile = {}
        if form_class:
            for name in form_class.Meta.fields:
                value = getattr(instance, name, None) if instance else None
                if name in ("image", "cv"):
                    profile[name] = media_url(request, value) if value else None
                else:
                    profile[name] = value or ""
        return Response(
            {
                "user_type": user.user_type,
                "user_type_label": user.get_user_type_display(),
                "base": {
                    "first_name": user.first_name,
                    "last_name": user.last_name,
                    "phone_number": user.phone_number,
                },
                "profile": profile,
            }
        )

    base_form = BaseProfileForm(request.data, instance=user)
    specific_form = (
        form_class(request.data, request.FILES, instance=instance)
        if form_class
        else None
    )
    base_ok = base_form.is_valid()
    specific_ok = specific_form.is_valid() if specific_form else True
    if not (base_ok and specific_ok):
        errors = dict(base_form.errors)
        if specific_form:
            errors.update(specific_form.errors)
        return form_error(errors)

    base_form.save()
    if specific_form:
        profile = specific_form.save(commit=False)
        profile.user = user
        profile.save()
    user.profile_completed = True
    user.save(update_fields=["profile_completed"])
    return Response({"redirect": reverse("accounts:dashboard")})
