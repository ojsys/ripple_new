from django.urls import path

from apps.core.spa import (
    spa_alias,  # these paths are answered by spa_urlpatterns; kept for reverse()
)

from . import views

app_name = "cms"

urlpatterns = [
    path("about/", spa_alias, name="about_page"),
    path("contact/", spa_alias, name="contact_page"),
    path("contact/ajax/", views.contact_ajax, name="contact_ajax"),
    path("testimonials/", spa_alias, name="testimonials"),
    path("team/", spa_alias, name="team"),
    # Legal Pages
    path("legal/<str:page_type>/", spa_alias, name="legal_page"),
    path("terms-of-service/", spa_alias, name="terms_of_service"),
    path("investor-terms/", spa_alias, name="investor_terms"),
    path("privacy-policy/", spa_alias, name="privacy_policy"),
    path("cookie-policy/", spa_alias, name="cookie_policy"),
]
