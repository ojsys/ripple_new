"""Superadmin analytics pages (legacy templates). The numbers live in apps.core.analytics."""
import json

from django.contrib.admin.views.decorators import staff_member_required
from django.shortcuts import render

from .analytics import platform_context, srt_context


def _with_json(context, keys):
    for key in keys:
        context[key] = json.dumps(context[key])
    return context


@staff_member_required
def analytics_dashboard(request):
    context = _with_json(platform_context(request.GET), ['user_registration_chart', 'investment_trend_chart', 'users_by_type_chart', 'monthly_revenue_chart'])
    return render(request, 'core/superadmin_dashboard.html', context)


@staff_member_required
def srt_analytics(request):
    context = _with_json(srt_context(), ['purchase_chart', 'investment_chart', 'flow_chart', 'tx_type_chart', 'monthly_purchase_chart'])
    return render(request, 'core/srt_analytics.html', context)
