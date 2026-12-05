"""Account settings: personal details, role profile, photo, password and email verification."""

from django import forms
from django.contrib.auth import update_session_auth_hash
from django.contrib.auth.forms import PasswordChangeForm
from django.urls import reverse
from rest_framework.decorators import api_view, parser_classes, permission_classes
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.accounts.forms import EditProfileForm, FounderProfileForm, InvestorProfileForm
from apps.accounts.models import FounderProfile, InvestorProfile
from apps.accounts.services import send_verification_email

from .auth_views import form_error
from .serializers import media_url

ROLE_FORMS = {
    "founder": (FounderProfile, FounderProfileForm),
    "investor": (InvestorProfile, InvestorProfileForm),
}
FILE_FIELDS = ("image", "cv")


class AvatarForm(forms.Form):
    profile_image = forms.ImageField()

    def clean_profile_image(self):
        image = self.cleaned_data["profile_image"]
        if image.size > 5 * 1024 * 1024:
            raise forms.ValidationError("Images must be 5 MB or smaller.")
        if (getattr(image, "content_type", "") or "").lower() not in (
            "image/jpeg",
            "image/png",
            "image/gif",
            "image/webp",
        ):
            raise forms.ValidationError("Upload a JPG, PNG, GIF or WebP image.")
        return image


def _role_profile(user):
    model, form_class = ROLE_FORMS.get(user.user_type, (None, None))
    instance = model.objects.filter(user=user).first() if model else None
    return instance, form_class


def _payload(request):
    user = request.user
    instance, form_class = _role_profile(user)
    profile = None
    if form_class:
        profile = {}
        for name in form_class.Meta.fields:
            value = getattr(instance, name, None) if instance else None
            profile[name] = (
                (media_url(request, value) if value else None)
                if name in FILE_FIELDS
                else (value or "")
            )
    base = {name: getattr(user, name) or "" for name in EditProfileForm.Meta.fields}
    return {
        "username": user.username,
        "email": user.email,
        "email_verified": user.email_verified,
        "user_type": user.user_type,
        "user_type_label": user.get_user_type_display(),
        "avatar": (
            media_url(request, user.profile_image) if user.profile_image else None
        ),
        "joined": user.date_joined,
        "base": base,
        "countries": [
            {"value": v, "label": l} for v, l in EditProfileForm.COUNTRIES if v
        ],
        "profile": profile,
        "links": {
            "partner_profile": (
                reverse("srt:partner_profile")
                if user.user_type == "partner" or user.is_srt_partner
                else None
            ),
        },
    }


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
@parser_classes([MultiPartParser, FormParser, JSONParser])
def account(request):
    if request.method == "GET":
        return Response(_payload(request))
    user = request.user
    base_form = EditProfileForm(request.data, instance=user)
    instance, form_class = _role_profile(user)
    role_form = None
    if form_class:
        # A file input left empty keeps the current file.
        role_form = form_class(request.data, request.FILES, instance=instance)
    ok = base_form.is_valid() & (role_form.is_valid() if role_form else True)
    if not ok:
        errors = dict(base_form.errors)
        if role_form:
            errors.update(role_form.errors)
        return form_error(errors)
    base_form.save()
    if role_form:
        profile = role_form.save(commit=False)
        profile.user = user
        profile.save()
    return Response({"detail": "Your details are saved.", **_payload(request)})


@api_view(["POST"])
@permission_classes([IsAuthenticated])
@parser_classes([MultiPartParser, FormParser])
def avatar(request):
    form = AvatarForm(request.data, request.FILES)
    if not form.is_valid():
        return form_error(form)
    user = request.user
    user.profile_image = form.cleaned_data["profile_image"]
    user.save(update_fields=["profile_image"])
    return Response(
        {"detail": "Photo updated.", "avatar": media_url(request, user.profile_image)}
    )


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def change_password(request):
    form = PasswordChangeForm(
        request.user,
        {
            "old_password": request.data.get("old_password", ""),
            "new_password1": request.data.get("new_password1", ""),
            "new_password2": request.data.get("new_password2", ""),
        },
    )
    if not form.is_valid():
        return form_error(form)
    form.save()
    update_session_auth_hash(request, form.user)  # stay logged in on this device
    return Response({"detail": "Password changed."})


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def resend_verification(request):
    if request.user.email_verified:
        return Response({"detail": "Your email is already verified."})
    if not send_verification_email(request, request.user):
        return Response(
            {"detail": "We couldn’t send the email just now. Please try again later."},
            status=503,
        )
    return Response(
        {"detail": f"We’ve sent a verification link to {request.user.email}."}
    )
