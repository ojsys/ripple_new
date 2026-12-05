"""LaunchPadi LMS: course overview, dashboard, modules, lessons and deliverables."""

from django.shortcuts import get_object_or_404
from django.urls import reverse
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, BasePermission, IsAuthenticated
from rest_framework.response import Response

from apps.core.sanitize import clean_html
from apps.lms import services as lms
from apps.lms.models import (
    LMSDeliverable,
    LMSDeliverableSubmission,
    LMSEnrollment,
    LMSLesson,
    LMSModule,
)

from .serializers import media_url


class HasLMSAccess(BasePermission):
    message = (
        "The course is open to founders accepted into LaunchPadi. If your application was approved "
        "and you still can't get in, contact info@startupripple.com."
    )

    def has_permission(self, request, view):
        return lms.can_access(request.user)


STUDENT = [IsAuthenticated, HasLMSAccess]


def _module_card(request, state):
    m = state["module"]
    return {
        "id": m.id,
        "week": m.week_number,
        "title": m.title,
        "image": media_url(request, m.cover_image),
        "lessons": state["total"],
        "done": state["done"],
        "percent": state["percent"],
        "unlocked": state["unlocked"],
        "current": state["current"],
        "minutes": sum(l.estimated_minutes for l in state["lessons"]),
        "has_deliverable": hasattr(m, "deliverable"),
    }


def _submission(request, s):
    if not s:
        return None
    return {
        "status": s.status,
        "status_label": s.get_status_display(),
        "text": s.submission_text,
        "file": media_url(request, s.file_upload),
        "file_name": s.file_upload.name.rsplit("/", 1)[-1] if s.file_upload else None,
        "submitted_at": s.submitted_at,
        "feedback": s.feedback or None,
    }


def _course_and_enrollment(request):
    course = lms.active_course()
    if not course:
        return None, None
    return course, lms.enrollment_for(request.user, course)


@api_view(["GET"])
@permission_classes([AllowAny])
def home(request):
    course = lms.active_course()
    user = request.user
    modules = lms.published_modules(course) if course else []
    enrolled = bool(
        course
        and user.is_authenticated
        and LMSEnrollment.objects.filter(user=user, course=course).exists()
    )
    return Response(
        {
            "course": (
                {"title": course.title, "description": clean_html(course.description)}
                if course
                else None
            ),
            "modules": [
                {
                    "id": m.id,
                    "week": m.week_number,
                    "title": m.title,
                    "image": media_url(request, m.cover_image),
                    "lessons": m.lessons.filter(is_published=True).count(),
                }
                for m in modules
            ],
            "enrolled": enrolled,
            "can_access": lms.can_access(user),
            "urls": {
                "apply": reverse("incubator:apply"),
                "program": reverse("incubator:incubator_page"),
            },
        }
    )


@api_view(["POST"])
@permission_classes(STUDENT)
def enroll(request):
    course, _ = _course_and_enrollment(request)
    if not course:
        return Response({"detail": "No course is open at the moment."}, status=409)
    return Response(
        {
            "detail": "You're enrolled! Start with Week 1.",
            "redirect": reverse("lms:lms_dashboard"),
        }
    )


@api_view(["GET"])
@permission_classes(STUDENT)
def dashboard(request):
    course, enrollment = _course_and_enrollment(request)
    if not course:
        return Response({"detail": "No course is open at the moment."}, status=404)
    states = lms.module_states(enrollment, lms.published_modules(course))
    submissions = {
        s.deliverable.module_id: s
        for s in LMSDeliverableSubmission.objects.filter(
            enrollment=enrollment
        ).select_related("deliverable")
    }
    current = next((s for s in states if s["current"]), None)
    next_lesson = None
    if current:
        done_ids = enrollment.completed_lesson_ids()
        lesson = next((l for l in current["lessons"] if l.id not in done_ids), None)
        if lesson:
            next_lesson = {
                "id": lesson.id,
                "title": lesson.title,
                "week": current["module"].week_number,
                "module": current["module"].title,
                "minutes": lesson.estimated_minutes,
            }
    cards = []
    for s in states:
        card = _module_card(request, s)
        sub = submissions.get(s["module"].id)
        card["deliverable_status"] = sub.get_status_display() if sub else None
        cards.append(card)
    return Response(
        {
            "course": {"title": course.title},
            "first_name": request.user.first_name or request.user.username,
            "enrolled_at": enrollment.enrolled_at,
            "percent": enrollment.total_progress_percent(),
            "lessons_done": len(enrollment.completed_lesson_ids()),
            "lessons_total": sum(s["total"] for s in states),
            "deliverables_submitted": len(submissions),
            "next_lesson": next_lesson,
            "modules": cards,
        }
    )


def _locked(enrollment, module):
    try:
        lms.ensure_unlocked(enrollment, module)
    except lms.LMSError as e:
        return Response({"detail": str(e), "code": "locked"}, status=403)
    return None


@api_view(["GET"])
@permission_classes(STUDENT)
def module_detail(request, pk):
    module = get_object_or_404(
        LMSModule.objects.select_related("course"), pk=pk, is_published=True
    )
    enrollment = lms.enrollment_for(request.user, module.course)
    blocked = _locked(enrollment, module)
    if blocked:
        return blocked
    done_ids = enrollment.completed_lesson_ids()
    lessons = lms.published_lessons(module)
    deliverable = getattr(module, "deliverable", None)
    submission = (
        LMSDeliverableSubmission.objects.filter(
            enrollment=enrollment, deliverable=deliverable
        ).first()
        if deliverable
        else None
    )
    modules = lms.published_modules(module.course)
    idx = next(i for i, m in enumerate(modules) if m.pk == module.pk)
    nxt = modules[idx + 1] if idx + 1 < len(modules) else None
    return Response(
        {
            "id": module.id,
            "week": module.week_number,
            "title": module.title,
            "image": media_url(request, module.cover_image),
            "overview": clean_html(module.overview),
            "objectives": clean_html(module.learning_objectives),
            "lessons": [
                {
                    "id": l.id,
                    "title": l.title,
                    "minutes": l.estimated_minutes,
                    "done": l.id in done_ids,
                }
                for l in lessons
            ],
            "percent": (
                int(sum(1 for l in lessons if l.id in done_ids) / len(lessons) * 100)
                if lessons
                else 0
            ),
            "exercises": [
                {
                    "id": e.id,
                    "title": e.title,
                    "instructions": clean_html(e.instructions),
                    "tips": clean_html(e.tips) or None,
                }
                for e in module.exercises.all()
            ],
            "deliverable": (
                {
                    "id": deliverable.id,
                    "title": deliverable.title,
                    "description": clean_html(deliverable.description),
                    "format": deliverable.format_guidance,
                    "example_link": deliverable.example_link or None,
                    "submission": _submission(request, submission),
                }
                if deliverable
                else None
            ),
            "next_module": (
                {
                    "id": nxt.id,
                    "week": nxt.week_number,
                    "title": nxt.title,
                    "unlocked": enrollment.is_module_unlocked(nxt, modules),
                }
                if nxt
                else None
            ),
        }
    )


@api_view(["GET"])
@permission_classes(STUDENT)
def lesson_detail(request, pk):
    lesson = get_object_or_404(
        LMSLesson.objects.select_related("module__course"),
        pk=pk,
        is_published=True,
        module__is_published=True,
    )
    enrollment = lms.enrollment_for(request.user, lesson.module.course)
    blocked = _locked(enrollment, lesson.module)
    if blocked:
        return blocked
    done_ids = enrollment.completed_lesson_ids()
    lessons = lms.published_lessons(lesson.module)
    idx = next(i for i, l in enumerate(lessons) if l.pk == lesson.pk)
    brief = lambda l: {"id": l.id, "title": l.title} if l else None  # noqa: E731
    return Response(
        {
            "id": lesson.id,
            "title": lesson.title,
            "minutes": lesson.estimated_minutes,
            "content": clean_html(lesson.content),
            "done": lesson.id in done_ids,
            "position": idx + 1,
            "count": len(lessons),
            "module": {
                "id": lesson.module.id,
                "week": lesson.module.week_number,
                "title": lesson.module.title,
            },
            "outline": [
                {"id": l.id, "title": l.title, "done": l.id in done_ids}
                for l in lessons
            ],
            "previous": brief(lessons[idx - 1] if idx > 0 else None),
            "next": brief(lessons[idx + 1] if idx + 1 < len(lessons) else None),
        }
    )


@api_view(["POST"])
@permission_classes(STUDENT)
def complete_lesson(request, pk):
    lesson = get_object_or_404(
        LMSLesson.objects.select_related("module__course"), pk=pk, is_published=True
    )
    enrollment = lms.enrollment_for(request.user, lesson.module.course)
    try:
        nxt = lms.complete_lesson(enrollment, lesson)
    except lms.LMSError as e:
        return Response({"detail": str(e)}, status=403)
    return Response(
        {
            "next": {"id": nxt.id, "title": nxt.title} if nxt else None,
            "module_id": lesson.module_id,
            "module_percent": enrollment.module_progress_percent(lesson.module),
        }
    )


@api_view(["POST"])
@permission_classes(STUDENT)
def submit_deliverable(request, pk):
    deliverable = get_object_or_404(
        LMSDeliverable.objects.select_related("module__course"), pk=pk
    )
    try:
        submission, created = lms.submit_deliverable(
            user=request.user,
            deliverable=deliverable,
            text=request.data.get("submission_text", ""),
            upload=request.FILES.get("file_upload"),
        )
    except lms.LMSError as e:
        return Response(
            {"detail": str(e), "errors": {"submission": [str(e)]}}, status=400
        )
    return Response(
        {
            "detail": (
                "Deliverable submitted! Your mentor will review it shortly."
                if created
                else "Deliverable updated."
            ),
            "submission": _submission(request, submission),
        },
        status=201 if created else 200,
    )
