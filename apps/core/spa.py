"""Serve the React single-page app shell for routes migrated to the new frontend."""
from django.shortcuts import render
from django.utils.html import strip_tags
from django.utils.text import Truncator

from apps.api.bootstrap import session_payload

DEFAULT_DESCRIPTION = (
    'StartUpRipple connects African founders with donors, investors and partners '
    'through crowdfunding, venture investment and SRT tokens.'
)


def _meta_for(request, url_name, kwargs):
    """Server-rendered <title>/OG tags so shared links and crawlers see real content."""
    meta = {'title': 'StartUpRipple: Fund the future of African innovation', 'description': DEFAULT_DESCRIPTION, 'image': None}
    if url_name == 'project_detail':
        from apps.projects.models import Project
        p = Project.objects.filter(slug=kwargs.get('slug'), status='approved').first()
        if p:
            meta['title'] = f'{p.title} · StartUpRipple'
            meta['description'] = Truncator(strip_tags(p.short_description or p.description or '')).chars(160)
            if p.image:
                meta['image'] = request.build_absolute_uri(p.image.url)
    elif url_name == 'project_list':
        meta['title'] = 'Discover projects · StartUpRipple'
    elif url_name == 'venture_list':
        meta['title'] = 'Invest in ventures · StartUpRipple'
    elif url_name == 'about_page':
        meta['title'] = 'About us · StartUpRipple'
    return meta


def spa_view(request, **kwargs):
    url_name = request.resolver_match.url_name if request.resolver_match else ''
    context = {
        'bootstrap': session_payload(request),
        'meta': _meta_for(request, url_name, kwargs),
    }
    return render(request, 'spa.html', context)
