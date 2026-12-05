"""Serve the React single-page app shell for routes migrated to the new frontend."""

from django.contrib import messages
from django.contrib.auth.decorators import login_required
from django.http import Http404
from django.shortcuts import redirect, render
from django.utils.html import strip_tags
from django.utils.text import Truncator

from apps.api.bootstrap import session_payload

DEFAULT_DESCRIPTION = (
    "StartUpRipple connects African founders with donors, investors and partners "
    "through crowdfunding, venture investment and SRT tokens."
)


SIMPLE_TITLES = {
    "about_page": "About us",
    "cms_about_page": "About us",
    "login": "Log in",
    "signup": "Create your account",
    "password_reset": "Reset your password",
    "password_reset_done": "Check your email",
    "password_reset_confirm": "Choose a new password",
    "password_reset_complete": "Password updated",
    "complete_profile": "Complete your profile",
    "registration_payment": "Registration fee",
    "profile_view": "Your account",
    "edit_profile": "Your account",
    "my_donations": "My donations",
    "my_investments": "My investments",
    "dashboard": "Dashboard",
    "my_projects": "My listings",
    "create_project": "Create a listing",
    "pending_investments": "Investments to review",
    "founder_withdrawals": "Withdrawals",
    "founder_withdrawal_detail": "Withdrawal",
    "become_partner": "Become an SRT partner",
    "srt_dashboard": "SRT dashboard",
    "buy_tokens": "Buy SRT tokens",
    "srt_project_list": "Invest with SRT",
    "srt_my_investments": "My SRT investments",
    "srt_investment_detail": "SRT investment",
    "transaction_history": "SRT transactions",
    "partner_profile": "Partner profile",
    "withdraw_tokens": "Cash out tokens",
    "my_withdrawals": "Token withdrawals",
    "withdrawal_detail": "Token withdrawal",
    "contact_page": "Contact us",
    "team": "Our team",
    "testimonials": "Success stories",
    "incubator_page": "LaunchPadi Accelerator",
    "incubator_apply": "Apply to LaunchPadi",
    "incubator_thank_you": "Application received",
    "sponsorship_page": "Sponsor a cohort",
    "sponsorship_thank_you": "Thank you",
    "lms_home": "LaunchPadi course",
    "lms_dashboard": "My LaunchPadi course",
    "analytics_dashboard": "Platform analytics",
    "srt_analytics": "SRT analytics",
    "staff_pending_purchases": "Unconfirmed token purchases",
    "staff_founder_withdrawals": "Founder payouts",
}


LEGAL_URLS = {
    "legal_page": None,
    "terms_of_service": "terms_of_service",
    "investor_terms": "investor_terms",
    "privacy_policy": "privacy_policy",
    "cookie_policy": "cookie_policy",
}


PROJECT_VERBS = {
    "make_pledge": "Back",
    "investment_proposal": "Invest in",
    "edit_project": "Edit",
    "add_update": "Post an update for",
    "founder_withdrawal_request": "Withdraw from",
    "invest_in_project": "Invest SRT in",
}


def _meta_for(request, url_name, kwargs):
    """Server-rendered <title>/OG tags so shared links and crawlers see real content."""
    meta = {
        "title": "StartUpRipple: Fund the future of African innovation",
        "description": DEFAULT_DESCRIPTION,
        "image": None,
    }
    if url_name == "project_detail":
        from apps.projects.models import Project

        p = Project.objects.filter(slug=kwargs.get("slug"), status="approved").first()
        if p:
            meta["title"] = f"{p.title} · StartUpRipple"
            meta["description"] = Truncator(
                strip_tags(p.short_description or p.description or "")
            ).chars(160)
            if p.image:
                meta["image"] = request.build_absolute_uri(p.image.url)
    elif url_name in PROJECT_VERBS:
        from apps.projects.models import Project

        p = Project.objects.filter(pk=kwargs.get("project_id")).only("title").first()
        if p:
            meta["title"] = f"{PROJECT_VERBS[url_name]} {p.title} · StartUpRipple"
    elif url_name == "project_list":
        meta["title"] = "Discover projects · StartUpRipple"
    elif url_name == "venture_list":
        meta["title"] = "Invest in ventures · StartUpRipple"
    elif url_name in LEGAL_URLS:
        from apps.cms.models import LegalPage

        page = LegalPage.get_page(LEGAL_URLS[url_name] or kwargs.get("page_type"))
        if page:
            meta["title"] = f"{page.title} · StartUpRipple"
    elif url_name in ("lms_module", "lms_lesson"):
        from apps.lms.models import LMSLesson, LMSModule

        obj = (
            (LMSModule if url_name == "lms_module" else LMSLesson)
            .objects.filter(pk=kwargs.get("pk"))
            .only("title")
            .first()
        )
        if obj:
            meta["title"] = f"{obj.title} · LaunchPadi"
    elif url_name in SIMPLE_TITLES:
        meta["title"] = f"{SIMPLE_TITLES[url_name]} · StartUpRipple"
    return meta


def spa_view(request, **kwargs):
    if request.method not in ("GET", "HEAD"):
        # Only a form on a page cached from before the React frontend posts here. The React
        # app talks to /api/v1/, so send the visitor back to the page to try again.
        messages.info(request, "This page has been updated. Please try that again.")
        return redirect(request.get_full_path())
    url_name = request.resolver_match.url_name if request.resolver_match else ""
    context = {
        "bootstrap": session_payload(request),
        "meta": _meta_for(request, url_name, kwargs),
    }
    return render(request, "spa.html", context)


# Same behaviour as the legacy @login_required views: anonymous visitors go to log in first.
spa_login_required = login_required(spa_view)


@login_required
def spa_founder_only(request, **kwargs):
    """Founder pages: other roles are sent away with a message, as the legacy views did."""
    if request.user.user_type != "founder":
        messages.error(request, "That page is only available to founders.")
        return redirect("accounts:dashboard")
    return spa_view(request, **kwargs)


@login_required
def spa_dashboard(request, **kwargs):
    if request.user.user_type == "partner":
        return redirect("srt:dashboard")
    return spa_view(request, **kwargs)


def _partner_gate(request):
    from apps.srt.services import is_partner

    if not is_partner(request.user):
        messages.info(
            request, "Become an SRT partner to access investment opportunities."
        )
        return redirect("srt:become_partner")
    return None


@login_required
def spa_partner_only(request, **kwargs):
    """SRT partner pages: same gate as the legacy @partner_required views."""
    return _partner_gate(request) or spa_view(request, **kwargs)


def _lms_gate(request):
    from apps.lms.services import can_access

    if not can_access(request.user):
        messages.warning(
            request,
            "Your account doesn't have access to the LaunchPadi program yet. "
            "If you've applied and been approved, contact us at info@startupripple.com.",
        )
        return redirect("lms:lms_home")
    return None


@login_required
def spa_lms_only(request, **kwargs):
    """LaunchPadi student pages: same gate as the legacy LMS views."""
    return _lms_gate(request) or spa_view(request, **kwargs)


@login_required
def spa_staff_only(request, **kwargs):
    """Staff pages. Others get a message instead of the admin login the legacy decorator showed."""
    if not request.user.is_staff:
        messages.error(request, "You do not have permission to access that page.")
        return redirect("accounts:dashboard")
    return spa_view(request, **kwargs)


# The app URLconfs keep their original patterns so reverse('app:name') still works, but
# spa_urlpatterns (ripple/urls.py) come first and answer those paths. spa_alias marks them.
spa_alias = spa_view


def spa_legal(page_type=None):
    """Legal pages: the SPA when the document is published in the CMS, else 404."""

    def view(request, **kwargs):
        from apps.cms.models import LegalPage

        if not LegalPage.get_page(page_type or kwargs.get("page_type")):
            raise Http404("Page not found")
        return spa_view(request, **kwargs)

    return view


def spa_not_found(request, exception=None):
    """404s render the React app (its NotFound page) inside the normal layout, with a real 404 status."""
    response = render(
        request,
        "spa.html",
        {
            "bootstrap": session_payload(request),
            "meta": {
                "title": "Page not found · StartUpRipple",
                "description": DEFAULT_DESCRIPTION,
                "image": None,
            },
        },
        status=404,
    )
    return response
