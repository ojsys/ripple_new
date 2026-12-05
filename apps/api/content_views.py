"""Public content and programme pages: contact, team, testimonials, legal, LaunchPadi, sponsorship."""

import html
import re
from urllib.parse import urlparse

from django.http import Http404
from django.urls import reverse
from django.utils import timezone
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle

from apps.cms.forms import ContactForm
from apps.cms.models import ContactPage, LegalPage, TeamMember, Testimonial
from apps.core.sanitize import clean_html
from apps.incubator.forms import IncubatorApplicationForm
from apps.incubator.models import IncubatorAcceleratorPage, IncubatorApplication
from apps.sponsorship.forms import SponsorshipInquiryForm
from apps.sponsorship.models import SponsorshipInquiry, SponsorshipPage, SponsorshipTier

from .auth_views import form_error
from .serializers import media_url
from .utils import enforce_csrf

# Hidden field real visitors never fill in; bots that fill every input do.
HONEYPOT = "company_website"


class PublicFormThrottle(AnonRateThrottle):
    """Caps anonymous form posts per IP. Reading the page is never throttled."""

    scope = "public_form"

    def allow_request(self, request, view):
        if request.method == "GET":
            return True
        return super().allow_request(request, view)


def _choices(field_choices):
    return [{"value": v, "label": str(l)} for v, l in field_choices if v != ""]


def _is_bot(request):
    return bool(str(request.data.get(HONEYPOT, "")).strip())


def _map_src(embed_code):
    """Only ever render a Google Maps iframe we build ourselves, from the admin's embed code."""
    m = re.search(r'src="([^"]+)"', embed_code or "")
    if not m:
        return None
    src = html.unescape(m.group(1))
    u = urlparse(src)
    if (
        u.scheme == "https"
        and u.hostname in ("www.google.com", "maps.google.com")
        and u.path.startswith("/maps")
    ):
        return src
    return None


def _paragraphs(text):
    """Plain text from a textarea, stored as simple HTML for the admin's rich-text fields."""
    blocks = [
        b.strip() for b in re.split(r"\n\s*\n", (text or "").strip()) if b.strip()
    ]
    return "".join(f'<p>{html.escape(b).replace(chr(10), "<br>")}</p>' for b in blocks)


# ---------------------------------------------------------------- contact, team, testimonials


@api_view(["GET", "POST"])
@permission_classes([AllowAny])
@throttle_classes([PublicFormThrottle])
@enforce_csrf
def contact(request):
    if request.method == "POST":
        if _is_bot(request):
            return Response(
                {"detail": "Thanks for your message! We will get back to you soon."}
            )
        form = ContactForm(
            {
                k: request.data.get(k, "")
                for k in ("name", "email", "subject", "message")
            }
        )
        if not form.is_valid():
            return form_error(form)
        form.save()
        return Response(
            {"detail": "Thanks for your message! We will get back to you soon."}
        )

    page = ContactPage.load()
    return Response(
        {
            "hero_title": page.hero_title,
            "hero_subtitle": page.hero_subtitle,
            "email": page.email,
            "phone": page.phone,
            "location": page.location,
            "whatsapp": page.whatsapp or None,
            "form_title": page.form_title,
            "office_hours": page.office_hours or None,
            "map_src": _map_src(page.map_embed_code) if page.show_map else None,
            "faqs": [
                {"question": f.question, "answer": f.answer}
                for f in page.faqs.filter(is_active=True).order_by("order")
            ],
        }
    )


@api_view(["GET"])
@permission_classes([AllowAny])
def team(request):
    members = TeamMember.objects.filter(is_active=True, is_visible=True).order_by(
        "order"
    )
    return Response(
        {
            "results": [
                {
                    "id": m.id,
                    "name": m.name,
                    "position": m.position,
                    "bio": clean_html(m.bio),
                    "image": media_url(request, m.image),
                    "linkedin_url": m.linkedin_url or None,
                }
                for m in members
            ]
        }
    )


@api_view(["GET"])
@permission_classes([AllowAny])
def testimonials(request):
    return Response(
        {
            "results": [
                {
                    "id": t.id,
                    "name": t.name,
                    "position": t.position,
                    "company": t.company,
                    "image": media_url(request, t.image),
                    "content": t.content,
                    "rating": t.rating,
                }
                for t in Testimonial.objects.filter(is_active=True)
            ]
        }
    )


@api_view(["GET"])
@permission_classes([AllowAny])
def legal(request, page_type):
    page = LegalPage.get_page(page_type)
    if not page:
        raise Http404
    return Response(
        {
            "type": page.page_type,
            "title": page.title,
            "subtitle": page.subtitle or None,
            "content": clean_html(page.content),
            "effective_date": page.effective_date,
            "version": page.version,
            "updated_at": page.updated_at,
            "show_toc": page.show_table_of_contents,
            "others": [
                {"type": p.page_type, "title": p.title, "href": p.get_absolute_url()}
                for p in LegalPage.objects.filter(is_published=True).exclude(pk=page.pk)
            ],
        }
    )


# ---------------------------------------------------------------- LaunchPadi


def _applications_open(page):
    if not page.is_accepting_applications:
        return False, "Applications are closed for this cohort."
    if page.application_deadline and page.application_deadline < timezone.now():
        return False, "The application deadline has passed."
    return True, None


@api_view(["GET"])
@permission_classes([AllowAny])
def incubator(request):
    from apps.incubator.views import FALLBACK_WEEKS
    from apps.lms.models import LMSModule

    page = IncubatorAcceleratorPage.load()
    weeks = (
        list(
            LMSModule.objects.filter(is_published=True)
            .order_by("week_number")
            .values_list("week_number", "title")
        )
        or FALLBACK_WEEKS
    )
    is_open, closed_reason = _applications_open(page)
    return Response(
        {
            "hero_title": page.hero_title,
            "hero_subtitle": page.hero_subtitle,
            "image": media_url(request, page.image),
            "stats": [
                {"value": page.stat_weeks, "label": "weeks"},
                {"value": page.stat_lessons, "label": "lessons"},
                {"value": page.stat_mentorship, "label": "mentorship"},
                {"value": page.stat_event, "label": "to finish"},
                {"value": page.stat_cost, "label": "to join"},
            ],
            "pillars": {
                "title": page.pillars_section_title,
                "subtitle": page.pillars_section_subtitle,
                "items": [
                    {
                        "title": p.title,
                        "description": p.description,
                        "cta_text": p.cta_text or None,
                        "cta_url": p.cta_url or None,
                    }
                    for p in page.pillars.filter(is_active=True)
                ],
            },
            "curriculum": {
                "title": page.curriculum_section_title,
                "subtitle": page.curriculum_section_subtitle,
                "weeks": [{"week": w, "title": t} for w, t in weeks],
            },
            "fit": {
                "title": page.who_section_title,
                "intro": page.who_section_intro,
                "good": clean_html(page.good_fit_items),
                "not_good_label": page.not_good_fit_label,
                "not_good": clean_html(page.not_good_fit_items),
                "look_for_title": page.look_for_section_title,
                "look_for": [
                    {"title": i.title, "description": i.description}
                    for i in page.look_for_items.all()
                ],
            },
            "process": {
                "subtitle": page.process_section_subtitle,
                "steps": [
                    {
                        "number": s.step_number,
                        "title": s.title,
                        "description": s.description,
                    }
                    for s in page.steps.all()
                ],
            },
            "program": {
                "title": page.title,
                "description": clean_html(page.program_description),
                "application_info": clean_html(page.application_info),
            },
            "applications": {
                "open": is_open,
                "closed_reason": closed_reason,
                "deadline": page.application_deadline,
                "cta_title": page.cta_title_open if is_open else page.cta_title_closed,
                "cta_body": page.cta_body_open if is_open else page.cta_body_closed,
            },
            "lms_url": reverse("lms:lms_home"),
        }
    )


APPLICATION_RICH_FIELDS = ("application_text", "traction", "team_background")


@api_view(["GET", "POST"])
@permission_classes([AllowAny])
@throttle_classes([PublicFormThrottle])
@enforce_csrf
def incubator_apply(request):
    page = IncubatorAcceleratorPage.load()
    is_open, closed_reason = _applications_open(page)
    if request.method == "GET":
        user = request.user if request.user.is_authenticated else None
        return Response(
            {
                "open": is_open,
                "closed_reason": closed_reason,
                "deadline": page.application_deadline,
                "stages": _choices(
                    IncubatorApplication._meta.get_field("stage").choices
                ),
                "prefill": {
                    "applicant_name": user.get_full_name() if user else "",
                    "applicant_email": user.email if user else "",
                    "applicant_phone": (
                        getattr(user, "phone_number", "") or "" if user else ""
                    ),
                },
            }
        )
    if not is_open:
        return Response({"detail": closed_reason}, status=409)
    if _is_bot(request):
        return Response({"detail": "Application received."}, status=201)

    fields = IncubatorApplicationForm._meta.fields
    data = {
        f: str(request.data.get(f, "")).strip() for f in fields if f != "pitch_deck"
    }
    for f in APPLICATION_RICH_FIELDS:
        data[f] = _paragraphs(data[f])
    form = IncubatorApplicationForm(
        data,
        (
            {"pitch_deck": request.FILES["pitch_deck"]}
            if "pitch_deck" in request.FILES
            else {}
        ),
    )
    if not form.is_valid():
        return form_error(form)
    application = form.save()
    return Response(
        {
            "detail": f"Thank you, {application.applicant_name}! Your application for "
            f'"{application.project}" has been submitted.',
            "redirect": reverse("incubator:thank_you"),
        },
        status=201,
    )


# ---------------------------------------------------------------- sponsorship


@api_view(["GET", "POST"])
@permission_classes([AllowAny])
@throttle_classes([PublicFormThrottle])
@enforce_csrf
def sponsorship(request):
    if request.method == "POST":
        if _is_bot(request):
            return Response(
                {
                    "detail": "Enquiry received.",
                    "redirect": reverse("sponsorship:thank_you"),
                },
                status=201,
            )
        form = SponsorshipInquiryForm(
            {
                f: request.data.get(f, "") or ""
                for f in SponsorshipInquiryForm._meta.fields
            }
        )
        if not form.is_valid():
            return form_error(form)
        form.save()
        return Response(
            {
                "detail": "Thanks! Our partnerships team will be in touch within two working days.",
                "redirect": reverse("sponsorship:thank_you"),
            },
            status=201,
        )

    page = SponsorshipPage.load()
    tiers = SponsorshipTier.objects.filter(is_active=True) if page.show_tiers else []
    return Response(
        {
            "hero_title": page.hero_title,
            "hero_subtitle": page.hero_subtitle,
            "intro": clean_html(page.intro_text),
            "why": clean_html(page.why_sponsor_text),
            "cta_text": page.cta_text,
            "tiers": [
                {
                    "id": t.id,
                    "name": t.name,
                    "price": t.price_display(),
                    "tagline": t.tagline,
                    "description": clean_html(t.description),
                    "benefits": clean_html(t.benefits),
                    "cohort_slots": t.cohort_slots,
                    "color": t.color_class,
                    "featured": t.is_featured,
                }
                for t in tiers
            ],
            "options": {
                "organization_type": _choices(SponsorshipInquiry.ORG_TYPE_CHOICES),
                "budget_range": _choices(SponsorshipInquiry.BUDGET_CHOICES),
                "tier": [
                    {"value": str(t.id), "label": t.name}
                    for t in SponsorshipTier.objects.filter(is_active=True)
                ],
            },
        }
    )
