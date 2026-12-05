from functools import wraps

from django.middleware.csrf import CsrfViewMiddleware
from rest_framework.response import Response


def enforce_csrf(view):
    """
    DRF's SessionAuthentication only checks CSRF for authenticated users. Endpoints that
    anonymous users write to (login, signup, password reset) get the same protection as
    Django's own auth views. Place directly above the function, under @api_view.
    """
    check = CsrfViewMiddleware(lambda request: None)

    @wraps(view)
    def wrapped(request, *args, **kwargs):
        if request.method not in ("GET", "HEAD", "OPTIONS", "TRACE"):
            django_request = getattr(request, "_request", request)
            check.process_request(django_request)
            reason = check.process_view(django_request, None, (), {})
            if reason is not None:
                return Response(
                    {
                        "detail": "Your session expired. Refresh the page and try again.",
                        "code": "csrf",
                    },
                    status=403,
                )
        return view(request, *args, **kwargs)

    return wrapped
