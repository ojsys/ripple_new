"""LaunchPadi LMS rules shared by the legacy views and the JSON API (apps.api)."""

import os

from django.utils.html import strip_tags

from .models import (
    LMSCourse,
    LMSDeliverableSubmission,
    LMSEnrollment,
    LMSLessonProgress,
)

DELIVERABLE_EXTENSIONS = {
    ".pdf",
    ".doc",
    ".docx",
    ".ppt",
    ".pptx",
    ".xls",
    ".xlsx",
    ".png",
    ".jpg",
    ".jpeg",
    ".txt",
}
MAX_DELIVERABLE_BYTES = 10 * 1024 * 1024


class LMSError(Exception):
    """A user-facing reason an LMS action can't go ahead."""


def can_access(user):
    """
    Founders accepted into LaunchPadi. An approved application grants access. Someone who
    applied but isn't approved (pending, waitlisted, rejected) has none, even if they
    enrolled themselves under the old "any application" rule. Without any application, an
    active enrollment (added by staff in admin) still counts.
    """
    from apps.incubator.models import IncubatorApplication

    if not user.is_authenticated or user.user_type != "founder":
        return False
    applications = IncubatorApplication.objects.filter(
        applicant_email__iexact=user.email
    )
    if applications.filter(status="approved").exists():
        return True
    if applications.exists():
        return False
    return LMSEnrollment.objects.filter(user=user, is_active=True).exists()


def active_course():
    return LMSCourse.objects.filter(is_active=True).first()


def enrollment_for(user, course):
    enrollment, _ = LMSEnrollment.objects.get_or_create(user=user, course=course)
    return enrollment


def published_modules(course):
    return list(course.modules.filter(is_published=True))


def published_lessons(module):
    return list(module.lessons.filter(is_published=True).order_by("order"))


def module_states(enrollment, modules):
    """Per-module progress, lock state and which module is 'current' (the first unlocked, unfinished one)."""
    done_ids = enrollment.completed_lesson_ids()
    states, found_current, previous_complete = [], False, True
    for i, module in enumerate(modules):
        lessons = published_lessons(module)
        done = sum(1 for lesson in lessons if lesson.id in done_ids)
        percent = int(done / len(lessons) * 100) if lessons else 0
        unlocked = i == 0 or previous_complete
        current = unlocked and percent < 100 and not found_current
        found_current = found_current or current
        states.append(
            {
                "module": module,
                "lessons": lessons,
                "done": done,
                "total": len(lessons),
                "percent": percent,
                "unlocked": unlocked,
                "current": current,
            }
        )
        # Same rule as LMSEnrollment.is_module_unlocked: the previous module must be 100%.
        previous_complete = percent == 100
    return states


def ensure_unlocked(enrollment, module):
    if not enrollment.is_module_unlocked(module):
        raise LMSError("Finish the previous week first to unlock this one.")


def complete_lesson(enrollment, lesson):
    ensure_unlocked(enrollment, lesson.module)
    LMSLessonProgress.objects.get_or_create(enrollment=enrollment, lesson=lesson)
    lessons = published_lessons(lesson.module)
    idx = next((i for i, l in enumerate(lessons) if l.pk == lesson.pk), None)
    return lessons[idx + 1] if idx is not None and idx + 1 < len(lessons) else None


def validate_deliverable_file(upload):
    if upload is None:
        return
    ext = os.path.splitext(upload.name)[1].lower()
    if ext not in DELIVERABLE_EXTENSIONS:
        raise LMSError("Upload a PDF, Word, PowerPoint, Excel, image or text file.")
    if upload.size > MAX_DELIVERABLE_BYTES:
        raise LMSError("Files must be 10 MB or smaller.")


def submit_deliverable(*, user, deliverable, text, upload):
    """Create or update the founder's submission. Returns (submission, created). Raises LMSError."""
    if not can_access(user):
        raise LMSError("Your account doesn't have access to LaunchPadi yet.")
    enrollment = enrollment_for(user, deliverable.module.course)
    ensure_unlocked(enrollment, deliverable.module)
    validate_deliverable_file(upload)
    text = (text or "").strip()
    existing = LMSDeliverableSubmission.objects.filter(
        enrollment=enrollment, deliverable=deliverable
    ).first()
    if not text and not upload and not (existing and existing.file_upload):
        raise LMSError("Write a response or attach a file.")
    if existing:
        if existing.status == "approved":
            raise LMSError("This deliverable has already been approved.")
        existing.submission_text = text
        if upload:
            existing.file_upload = upload
        existing.status = "submitted"
        existing.save()
        return existing, False
    return (
        LMSDeliverableSubmission.objects.create(
            enrollment=enrollment,
            deliverable=deliverable,
            submission_text=text,
            file_upload=upload,
        ),
        True,
    )


def reading_minutes(html):
    return max(1, round(len(strip_tags(html or "").split()) / 200))
