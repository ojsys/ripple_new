from django.contrib import messages
from django.contrib.auth.decorators import login_required
from django.shortcuts import get_object_or_404, redirect
from django.urls import reverse

from . import services as lms_services
from .models import LMSCourse, LMSEnrollment


def _can_access_lms(user):
    return lms_services.can_access(user)


def _lms_access_denied(request):
    """Redirect unauthenticated users to login; authenticated users to the LMS home with a message."""
    if not request.user.is_authenticated:
        return redirect(f"{reverse('accounts:login')}?next={request.path}")
    messages.warning(
        request,
        "Your account doesn't have access to the LaunchPadi program yet. "
        "If you've applied and been approved, contact us at info@startupripple.com.",
    )
    return redirect("lms:lms_home")


@login_required
def lms_enroll(request):
    if not _can_access_lms(request.user):
        messages.error(
            request,
            "The course is open to founders accepted into LaunchPadi. Apply first, and you'll get access once your application is approved.",
        )
        return _lms_access_denied(request)
    course = LMSCourse.objects.filter(is_active=True).first()
    if not course:
        messages.error(request, "No active course is available at the moment.")
        return redirect("lms:lms_home")
    enrollment, created = LMSEnrollment.objects.get_or_create(
        user=request.user, course=course
    )
    if created:
        messages.success(request, "You're enrolled! Start with Week 1 below.")
    return redirect("lms:lms_dashboard")


@login_required
def submit_deliverable(request, pk):
    if request.method != "POST":
        return redirect("lms:lms_dashboard")
    from .models import LMSDeliverable

    deliverable = get_object_or_404(LMSDeliverable, pk=pk)
    try:
        _, created = lms_services.submit_deliverable(
            user=request.user,
            deliverable=deliverable,
            text=request.POST.get("submission_text", ""),
            upload=request.FILES.get("file_upload"),
        )
    except lms_services.LMSError as e:
        messages.error(request, str(e))
    else:
        messages.success(
            request,
            (
                "Deliverable submitted! Your mentor will review it shortly."
                if created
                else "Deliverable updated successfully."
            ),
        )
    return redirect("lms:module_detail", pk=deliverable.module.pk)
