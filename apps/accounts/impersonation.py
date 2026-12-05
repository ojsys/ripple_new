"""
Superuser impersonation ("log in as") for support.

A superuser starts impersonating from the user admin (confirm page → POST).
Their own user id is kept in the session under IMPERSONATOR_SESSION_KEY so the
React app can show the red banner and stop_impersonation can switch back.
Every start/stop is written to the admin history (LogEntry) for an audit trail.
"""

import logging

from django.contrib import messages
from django.contrib.admin.models import CHANGE, LogEntry
from django.contrib.auth import get_user_model, login
from django.contrib.auth.decorators import login_required
from django.contrib.contenttypes.models import ContentType
from django.shortcuts import get_object_or_404, redirect, render
from django.urls import reverse
from django.views.decorators.http import require_POST

logger = logging.getLogger(__name__)

IMPERSONATOR_SESSION_KEY = "_impersonator_id"
BACKEND = "django.contrib.auth.backends.ModelBackend"


def get_impersonator(request):
    """The real (superuser) account behind this session, or None."""
    impersonator_id = request.session.get(IMPERSONATOR_SESSION_KEY)
    if not impersonator_id:
        return None
    return (
        get_user_model().objects.filter(pk=impersonator_id, is_superuser=True).first()
    )


def _log(actor, target, message):
    LogEntry.objects.log_action(
        user_id=actor.pk,
        content_type_id=ContentType.objects.get_for_model(target).pk,
        object_id=target.pk,
        object_repr=str(target)[:200],
        action_flag=CHANGE,
        change_message=message,
    )
    logger.info(
        "%s (id=%s): %s %s (id=%s)",
        actor.email,
        actor.pk,
        message,
        target.email,
        target.pk,
    )


def _login_preserving_last_login(request, user):
    """Log in as user without touching their last_login (impersonation isn't a real login)."""
    last_login = user.last_login
    login(request, user, backend=BACKEND)
    get_user_model().objects.filter(pk=user.pk).update(last_login=last_login)


@login_required
def start_impersonation(request, user_id):
    """GET: confirm page. POST: switch this session to the target user."""
    if not request.user.is_superuser or get_impersonator(request):
        messages.error(request, "Only superusers can log in as another user.")
        return redirect("projects:home")

    target = get_object_or_404(get_user_model(), pk=user_id)
    error = None
    if target.pk == request.user.pk:
        error = "You are already logged in as yourself."
    elif target.is_superuser:
        error = "Superuser accounts cannot be impersonated."
    elif not target.is_active:
        error = "This account is inactive and cannot be logged into."
    if error:
        messages.error(request, error)
        return redirect("admin:accounts_customuser_change", target.pk)

    if request.method != "POST":
        return render(request, "accounts/impersonate_confirm.html", {"target": target})

    reason = request.POST.get("reason", "").strip()
    impersonator = request.user
    _log(
        impersonator, target, f"Started impersonating{': ' + reason if reason else ''}"
    )

    # login() flushes the session when the user changes, so set our key afterwards
    _login_preserving_last_login(request, target)
    request.session[IMPERSONATOR_SESSION_KEY] = impersonator.pk

    messages.warning(
        request,
        f"You are now viewing the site as {target.get_full_name() or target.email}.",
    )
    return redirect("accounts:dashboard")


@require_POST
def stop_impersonation(request):
    """Switch back to the superuser who started the impersonation."""
    impersonator = get_impersonator(request)
    if impersonator is None:
        return redirect("projects:home")

    target = request.user
    _login_preserving_last_login(request, impersonator)
    if target.is_authenticated:
        _log(impersonator, target, "Stopped impersonating")
        messages.success(
            request, f"Stopped viewing as {target.get_full_name() or target.email}."
        )
        return redirect("admin:accounts_customuser_change", target.pk)
    return redirect("admin:accounts_customuser_changelist")
