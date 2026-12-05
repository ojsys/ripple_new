"""JSON API consumed by the React frontend (frontend/)."""

from django.core.exceptions import ValidationError
from django.core.paginator import Paginator
from django.core.validators import validate_email
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from apps.cms.models import (
    AboutPage,
    AlumniFounder,
    HomePage,
    NewsletterSubscriber,
    PartnerLogo,
    TeamMember,
    Testimonial,
)
from apps.core.sanitize import clean_html
from apps.projects.models import Category, Project

from .bootstrap import session_payload
from .serializers import (
    CategorySerializer,
    ProjectCardSerializer,
    ProjectDetailSerializer,
    media_url,
)

PAGE_SIZE = 12


def _cards(request, qs):
    items = list(qs)
    for p in items:
        # Keep amount_raised in sync with completed donations (same as the legacy views).
        p.recalculate_funding()
    return ProjectCardSerializer(items, many=True, context={"request": request}).data


def _testimonials(request, limit=6):
    return [
        {
            "id": t.id,
            "name": t.name,
            "position": t.position,
            "company": t.company,
            "image": media_url(request, t.image),
            "content": t.content,
            "rating": t.rating,
        }
        for t in Testimonial.objects.filter(is_active=True)[:limit]
    ]


@api_view(["GET"])
@permission_classes([AllowAny])
def session(request):
    return Response(session_payload(request))


@api_view(["GET"])
@permission_classes([AllowAny])
def home(request):
    hp = HomePage.load()
    approved = Project.objects.filter(status="approved").select_related(
        "category", "creator"
    )

    def f(name):
        return getattr(hp, name)

    stats = (
        [
            {"value": f(f"stat_{i}_value"), "label": f(f"stat_{i}_label")}
            for i in range(1, 5)
        ]
        if hp.show_stats
        else []
    )
    incubator_stats = [
        {
            "value": f(f"incubator_stat_{i}_value"),
            "label": f(f"incubator_stat_{i}_label"),
        }
        for i in range(1, 5)
    ]

    return Response(
        {
            "hero": {
                "title": hp.hero_title,
                "subtitle": hp.hero_subtitle,
                "background": media_url(request, hp.hero_background),
                "primary": {
                    "text": hp.hero_cta_primary_text,
                    "href": hp.hero_cta_primary_url,
                },
                "secondary": {
                    "text": hp.hero_cta_secondary_text,
                    "href": hp.hero_cta_secondary_url,
                },
            },
            "stats": stats,
            "how_it_works": {
                "show": hp.show_how_it_works,
                "title": hp.how_it_works_title,
                "subtitle": hp.how_it_works_subtitle,
                "steps": [
                    {"title": s.title, "description": s.description}
                    for s in hp.how_it_works_steps.all()
                ],
            },
            "featured": {
                "show": hp.show_featured_projects,
                "title": hp.featured_projects_title,
                "subtitle": hp.featured_projects_subtitle,
                "projects": _cards(
                    request,
                    approved.filter(listing_type="project").order_by(
                        "-is_featured", "-created_at"
                    )[:6],
                ),
                "ventures": _cards(
                    request,
                    approved.filter(listing_type="venture").order_by(
                        "-is_featured", "-created_at"
                    )[:6],
                ),
            },
            "srt": {
                "show": hp.show_srt_section,
                "title": hp.srt_title,
                "subtitle": hp.srt_subtitle,
                "description": clean_html(hp.srt_description),
                "image": media_url(request, hp.srt_image),
                "cta": {"text": hp.srt_cta_text, "href": hp.srt_cta_url},
            },
            "incubator": {
                "show": hp.show_incubator_section,
                "title": hp.incubator_title,
                "subtitle": hp.incubator_subtitle,
                "description": clean_html(hp.incubator_description),
                "image": media_url(request, hp.incubator_image),
                "youtube_url": hp.incubator_youtube_url,
                "stats": incubator_stats,
                "cta": {"text": hp.incubator_cta_text, "href": hp.incubator_cta_url},
                "gallery": [
                    {"image": media_url(request, g.image), "caption": g.caption}
                    for g in hp.accelerator_gallery.all()
                ],
            },
            "alumni": {
                "show": hp.show_alumni_section,
                "items": [
                    {
                        "id": a.id,
                        "name": a.name,
                        "startup_name": a.startup_name,
                        "cohort": a.cohort,
                        "industry": a.industry,
                        "photo": media_url(request, a.photo),
                        "outcome_tag": a.outcome_tag,
                        "outcome_tag_label": a.get_outcome_tag_display(),
                        "outcome": a.outcome,
                    }
                    for a in AlumniFounder.objects.filter(is_active=True)[:8]
                ],
            },
            "testimonials": {
                "show": hp.show_testimonials,
                "title": hp.testimonials_title,
                "subtitle": hp.testimonials_subtitle,
                "items": _testimonials(request),
            },
            "partners": {
                "show": hp.show_partners,
                "title": hp.partners_title,
                "items": [
                    {
                        "name": p.name,
                        "logo": media_url(request, p.logo),
                        "url": p.website_url,
                    }
                    for p in PartnerLogo.objects.filter(is_active=True)
                ],
            },
            "cta": {
                "show": hp.show_cta_section,
                "title": hp.cta_title,
                "subtitle": hp.cta_subtitle,
                "primary": {"text": hp.cta_primary_text, "href": hp.cta_primary_url},
                "secondary": {
                    "text": hp.cta_secondary_text,
                    "href": hp.cta_secondary_url,
                },
            },
            "newsletter": {
                "show": hp.show_newsletter,
                "title": hp.newsletter_title,
                "subtitle": hp.newsletter_subtitle,
            },
        }
    )


@api_view(["GET"])
@permission_classes([AllowAny])
def project_list(request):
    """Approved listings with the same filters as the legacy project_list view."""
    listing_type = request.GET.get("type", "project")
    if listing_type not in ("project", "venture"):
        listing_type = "project"

    qs = Project.objects.filter(
        status="approved", listing_type=listing_type
    ).select_related("category", "creator")

    category = request.GET.get("category")
    if category:
        qs = qs.filter(category__name__iexact=category)

    financing_type = request.GET.get("financing_type")
    if financing_type and listing_type == "venture":
        qs = qs.filter(financing_type=financing_type)

    q = request.GET.get("q", "").strip()
    if q:
        qs = qs.filter(
            Q(title__icontains=q)
            | Q(description__icontains=q)
            | Q(short_description__icontains=q)
        )

    sort = request.GET.get("sort", "newest")
    if sort == "oldest":
        qs = qs.order_by("created_at")
    elif sort == "most_funded":
        qs = qs.order_by("-amount_raised")
    elif sort == "ending_soon":
        qs = qs.filter(deadline__gt=timezone.now()).order_by("deadline")
    else:
        qs = qs.order_by("-created_at")

    page = Paginator(qs, PAGE_SIZE).get_page(request.GET.get("page"))
    return Response(
        {
            "results": _cards(request, page.object_list),
            "count": page.paginator.count,
            "page": page.number,
            "num_pages": page.paginator.num_pages,
            "categories": CategorySerializer(
                Category.objects.order_by("name"), many=True
            ).data,
        }
    )


@api_view(["GET"])
@permission_classes([AllowAny])
def project_detail(request, slug):
    project = get_object_or_404(
        Project.objects.select_related("category", "creator", "funding_type"),
        slug=slug,
    )
    is_owner = request.user.is_authenticated and project.creator_id == request.user.id
    if project.status != "approved" and not (is_owner or request.user.is_staff):
        return Response({"detail": "Not found."}, status=404)

    project.recalculate_funding()
    data = ProjectDetailSerializer(project, context={"request": request}).data

    # Actions stay on the legacy Django pages until those flows are migrated.
    from django.urls import reverse

    data["actions"] = {
        "pledge": reverse("projects:make_pledge", args=[project.id]),
        "invest": reverse("projects:investment_proposal", args=[project.id]),
        # Legacy behaviour: any approved venture accepts SRT tokens.
        "srt_invest": (
            reverse("srt:invest_in_project", args=[project.id])
            if project.is_venture and project.status == "approved"
            else None
        ),
        "edit": (
            reverse("projects:edit_project", args=[project.id]) if is_owner else None
        ),
        "add_update": (
            reverse("projects:add_update", args=[project.id]) if is_owner else None
        ),
    }

    related = (
        Project.objects.filter(
            status="approved",
            listing_type=project.listing_type,
            category=project.category,
        )
        .exclude(pk=project.pk)
        .select_related("category", "creator")
        .order_by("-created_at")[:3]
    )
    data["related"] = ProjectCardSerializer(
        related, many=True, context={"request": request}
    ).data
    return Response(data)


@api_view(["GET"])
@permission_classes([AllowAny])
def about(request):
    page = AboutPage.objects.first()
    team = TeamMember.objects.filter(is_active=True, is_visible=True).order_by("order")
    return Response(
        {
            "page": (
                {
                    "title": page.title,
                    "content": clean_html(page.content),
                    "mission": page.mission,
                    "vision": page.vision,
                    "image": media_url(request, page.about_image),
                    "video_url": page.about_video_url or None,
                }
                if page
                else None
            ),
            "team": [
                {
                    "id": m.id,
                    "name": m.name,
                    "position": m.position,
                    "bio": clean_html(m.bio),
                    "image": media_url(request, m.image),
                    "linkedin_url": m.linkedin_url or None,
                }
                for m in team
            ],
            "testimonials": _testimonials(request),
        }
    )


@api_view(["POST"])
@permission_classes([AllowAny])
def newsletter_subscribe(request):
    email = str(request.data.get("email", "")).strip().lower()
    try:
        validate_email(email)
    except ValidationError:
        return Response({"detail": "Please enter a valid email address."}, status=400)
    NewsletterSubscriber.objects.get_or_create(email=email)
    return Response({"detail": "Thanks for subscribing!"})
