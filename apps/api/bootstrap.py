"""Initial state embedded into the SPA shell (and served at /api/v1/session/)."""

from django.contrib.messages import get_messages
from django.middleware.csrf import get_token
from django.urls import reverse
from django.utils import timezone

from apps.cms.models import Announcement, SiteSettings, SocialMediaLink


def _menu_for(user):
    """Role-based account menu. Built server-side so URLs come from reverse()."""
    items = [
        {
            "label": "Dashboard",
            "href": reverse("accounts:dashboard"),
            "icon": "layout-dashboard",
        },
        {
            "label": "Edit profile",
            "href": reverse("accounts:edit_profile"),
            "icon": "user-pen",
        },
    ]
    t = user.user_type
    if t == "founder":
        items += [
            {
                "label": "My projects",
                "href": reverse("projects:my_projects"),
                "icon": "folder",
            },
            {
                "label": "Create a listing",
                "href": reverse("projects:create_project"),
                "icon": "circle-plus",
            },
            {
                "label": "Withdrawals",
                "href": reverse("funding:founder_withdrawals"),
                "icon": "banknote",
            },
        ]
    elif t == "partner":
        items += [
            {
                "label": "SRT dashboard",
                "href": reverse("srt:dashboard"),
                "icon": "coins",
            },
            {
                "label": "Buy tokens",
                "href": reverse("srt:buy_tokens"),
                "icon": "shopping-cart",
            },
            {
                "label": "Invest in ventures",
                "href": reverse("srt:srt_project_list"),
                "icon": "briefcase",
            },
        ]
    elif t == "investor":
        items.append(
            {
                "label": "My investments",
                "href": reverse("projects:my_investments"),
                "icon": "trending-up",
            }
        )
        if user.is_srt_partner:
            items.append(
                {
                    "label": "SRT dashboard",
                    "href": reverse("srt:dashboard"),
                    "icon": "coins",
                }
            )
    elif t == "donor":
        items.append(
            {
                "label": "My donations",
                "href": reverse("projects:my_donations"),
                "icon": "heart",
            }
        )

    staff = []
    if user.is_staff:
        staff = [
            {
                "label": "Analytics",
                "href": reverse("core:analytics_dashboard"),
                "icon": "chart-line",
            },
            {
                "label": "SRT analytics",
                "href": reverse("core:srt_analytics"),
                "icon": "coins",
            },
            {
                "label": "Confirm token purchases",
                "href": reverse("srt:staff_pending_purchases"),
                "icon": "badge-check",
            },
            {
                "label": "Founder withdrawals",
                "href": reverse("funding:staff_founder_withdrawals"),
                "icon": "arrow-left-right",
            },
            {"label": "Django admin", "href": reverse("admin:index"), "icon": "shield"},
        ]
    return items, staff


def user_payload(request):
    user = request.user
    if not user.is_authenticated:
        return None
    menu, staff_menu = _menu_for(user)
    avatar = None
    if user.profile_image:
        try:
            avatar = user.profile_image.url
        except ValueError:
            pass
    return {
        "id": user.id,
        "username": user.username,
        "email": user.email,
        "first_name": user.first_name,
        "last_name": user.last_name,
        "full_name": user.get_full_name() or user.username,
        "user_type": user.user_type,
        "user_type_label": user.get_user_type_display(),
        "avatar": avatar,
        "is_staff": user.is_staff,
        "is_srt_partner": user.is_srt_partner,
        "profile_completed": user.profile_completed,
        "menu": menu,
        "staff_menu": staff_menu,
    }


def site_payload():
    try:
        s = SiteSettings.load()
    except Exception:
        s = None

    def url(f):
        try:
            return f.url if f else None
        except ValueError:
            return None

    now = timezone.now()
    return {
        "name": (s.site_name if s else None) or "StartUpRipple",
        "logo": url(s.logo) if s else None,
        "favicon": url(s.favicon) if s else None,
        "usd_to_ngn_rate": float(s.usd_to_ngn_rate) if s else 1600.0,
        "socials": [
            {"platform": l.platform, "url": l.url}
            for l in SocialMediaLink.objects.all().order_by("order")
        ],
        "announcements": [
            {"id": a.id, "message": a.message, "style": a.style}
            for a in Announcement.objects.filter(
                is_active=True, start_date__lte=now, end_date__gte=now
            )
        ],
    }


def session_payload(request):
    from apps.accounts.impersonation import get_impersonator

    impersonator = get_impersonator(request) if hasattr(request, "session") else None
    # Django flash messages (e.g. set by Paystack callbacks before redirecting into the SPA).
    flash = (
        [
            {"level": m.level_tag or "info", "message": str(m)}
            for m in get_messages(request)
        ]
        if hasattr(request, "_messages")
        else []
    )

    return {
        "csrfToken": get_token(request),
        "messages": flash,
        "user": user_payload(request),
        "impersonator": (
            {
                "name": impersonator.get_full_name() or impersonator.username,
                "stop_url": reverse("accounts:stop_impersonation"),
            }
            if impersonator
            else None
        ),
        "site": site_payload(),
        "urls": {
            "login": reverse("accounts:login"),
            "signup": reverse("accounts:signup"),
            "logout": reverse("accounts:logout"),
            "password_reset": reverse("accounts:password_reset"),
            "dashboard": reverse("accounts:dashboard"),
            "create_project": reverse("projects:create_project"),
            "contact": reverse("cms:contact_page"),
            "incubator": reverse("incubator:incubator_page"),
            "incubator_apply": reverse("incubator:apply"),
            "sponsorship": reverse("sponsorship:sponsorship_page"),
            "srt_ventures": reverse("srt:srt_project_list"),
            "become_partner": reverse("srt:become_partner"),
            "terms": reverse("cms:terms_of_service"),
            "privacy": reverse("cms:privacy_policy"),
            "cookies": reverse("cms:cookie_policy"),
            "investor_terms": reverse("cms:investor_terms"),
            "newsletter": reverse("projects:subscribe_newsletter"),
        },
    }
