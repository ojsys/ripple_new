from django.contrib import messages
from django.shortcuts import redirect


def submit_inquiry(request):
    """
    Retired: the sponsorship form posts to /api/v1/programs/sponsorship/, which has spam
    protection. A form from a page cached before the change lands here; send it back.
    """
    if request.method == "POST":
        messages.info(
            request, "This page has been updated. Please send your enquiry again."
        )
    return redirect("sponsorship:sponsorship_page")
