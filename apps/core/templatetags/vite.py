"""Emit <script>/<link> tags for the React bundle built by Vite (frontend/)."""

import json
from functools import lru_cache
from pathlib import Path

from django import template
from django.conf import settings
from django.templatetags.static import static
from django.utils.html import format_html, format_html_join
from django.utils.safestring import mark_safe

register = template.Library()

ENTRY = "src/main.tsx"
MANIFEST = Path(settings.BASE_DIR) / "static" / "spa" / "manifest.json"


@lru_cache(maxsize=1)
def _manifest():
    with open(MANIFEST) as f:
        return json.load(f)


@register.simple_tag
def vite_assets():
    dev = getattr(settings, "VITE_DEV_SERVER", "")
    if dev:
        dev = dev.rstrip("/")
        return format_html(
            '<script type="module">'
            'import RefreshRuntime from "{0}/@react-refresh";'
            "RefreshRuntime.injectIntoGlobalHook(window);"
            "window.$RefreshReg$ = () => {{}};window.$RefreshSig$ = () => (type) => type;"
            "window.__vite_plugin_react_preamble_installed__ = true;"
            "</script>"
            '<script type="module" src="{0}/@vite/client"></script>'
            '<script type="module" src="{0}/{1}"></script>',
            dev,
            ENTRY,
        )

    if settings.DEBUG:
        _manifest.cache_clear()  # pick up fresh builds without restarting runserver
    chunk = _manifest()[ENTRY]
    css = format_html_join(
        "",
        '<link rel="stylesheet" href="{}">',
        ((static(f"spa/{c}"),) for c in chunk.get("css", [])),
    )
    # Preload the chunks the entry imports (the vendor chunk) so they download in parallel.
    preload = format_html_join(
        "",
        '<link rel="modulepreload" href="{}">',
        (
            (static(f"spa/{_manifest()[name]['file']}"),)
            for name in chunk.get("imports", [])
            if name in _manifest()
        ),
    )
    js = format_html(
        '<script type="module" src="{}"></script>', static(f"spa/{chunk['file']}")
    )
    return mark_safe(css + preload + js)
