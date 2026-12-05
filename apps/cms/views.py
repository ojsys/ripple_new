from django.http import JsonResponse
from django.views.decorators.http import require_POST


@require_POST
def contact_ajax(request):
    """
    Retired: the contact form posts to /api/v1/content/contact/, which has spam protection
    (rate limit and honeypot). This old endpoint had neither, so it no longer saves anything.
    """
    return JsonResponse(
        {
            "success": False,
            "message": "This form has moved. Please reload the contact page and send your message again.",
        },
        status=410,
    )
