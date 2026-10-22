from django.shortcuts import render, redirect, get_object_or_404
from django.contrib.auth.decorators import login_required
from django.contrib import messages
from django.core.paginator import Paginator
from django.db.models import Sum
from django.conf import settings
from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_POST
from decimal import Decimal
import hmac

from apps.projects.models import Project
from .models import FounderWithdrawalRequest
from .forms import FounderWithdrawalForm
from .fees import summarise_project_fees, WITHDRAWAL_FEE_RATE
from .paystack_transfer import sync_withdrawal_status, sync_processing_withdrawals
from .emails import send_withdrawal_request_to_admin, send_withdrawal_request_to_founder


@login_required
def founder_withdrawal_request(request, project_id):
    """Founder requests withdrawal of investment funds for a specific project."""
    if request.user.user_type != 'founder':
        messages.error(request, 'Only founders can request withdrawals.')
        return redirect('accounts:dashboard')

    project = get_object_or_404(
        Project,
        id=project_id,
        creator=request.user,
        listing_type='venture',
        status='approved',
    )

    fee_summary = summarise_project_fees(project)
    available = FounderWithdrawalRequest.get_available_amount(project)

    pending_withdrawals = FounderWithdrawalRequest.objects.filter(
        project=project,
        status__in=['pending', 'approved', 'processing']
    )
    project_withdrawals = FounderWithdrawalRequest.objects.filter(
        project=project, status__in=FounderWithdrawalRequest.BALANCE_STATUSES
    )
    locked = sum((w.gross_debit_usd for w in project_withdrawals if w.status != 'completed'), Decimal('0'))
    withdrawn = sum((w.gross_debit_usd for w in project_withdrawals if w.status == 'completed'), Decimal('0'))
    max_fee = (available * WITHDRAWAL_FEE_RATE).quantize(Decimal('0.01'))

    from .paystack_transfer import fetch_banks
    banks = fetch_banks()  # [(code, name), ...] from Paystack API, cached 24h

    if request.method == 'POST':
        form = FounderWithdrawalForm(request.POST, project=project, banks=banks)
        if form.is_valid():
            try:
                withdrawal = form.save(commit=False)
                withdrawal.project = project
                withdrawal.founder = request.user
                # bank_name currently holds the bank code (choice value) — resolve it
                selected_code = withdrawal.bank_name
                bank_display = dict(banks).get(selected_code, selected_code)
                withdrawal.bank_name = bank_display
                withdrawal.bank_code = selected_code
                withdrawal.save()
                send_withdrawal_request_to_admin(withdrawal)
                send_withdrawal_request_to_founder(withdrawal)
                messages.success(
                    request,
                    f'Withdrawal request for ${withdrawal.amount_usd:,.2f} submitted successfully! '
                    f'A {withdrawal.fee_percent_display} fee of ${withdrawal.fee_usd:,.2f} applies — '
                    f'you will receive ₦{withdrawal.amount_ngn:,.2f} once approved and processed.'
                )
                return redirect('funding:founder_withdrawal_detail', reference=withdrawal.reference)
            except Exception as e:
                messages.error(request, f'Could not save withdrawal request: {e}')
        else:
            for field, errors in form.errors.items():
                for error in errors:
                    messages.error(request, f'{field}: {error}' if field != '__all__' else error)
    else:
        form = FounderWithdrawalForm(project=project, banks=banks)

    context = {
        'project': project,
        'form': form,
        'available': available,
        'locked': locked,
        'withdrawn': withdrawn,
        'pending_withdrawals': pending_withdrawals,
        'ngn_rate': FounderWithdrawalRequest.NGN_RATE,
        'fee_summary': fee_summary,
        'max_fee': max_fee,
        'max_net': available - max_fee,
        'max_net_ngn': (available - max_fee) * FounderWithdrawalRequest.NGN_RATE,
        'fee_rate': WITHDRAWAL_FEE_RATE,
        'fee_percent': f"{(WITHDRAWAL_FEE_RATE * 100).normalize():f}",
    }
    return render(request, 'funding/founder_withdrawal_form.html', context)


@login_required
def founder_withdrawal_detail(request, reference):
    """View a specific withdrawal request."""
    withdrawal = get_object_or_404(
        FounderWithdrawalRequest,
        reference=reference,
        founder=request.user,
    )
    if withdrawal.status == 'processing':
        # No webhook reaches this app, so check Paystack live while the founder is looking
        sync_withdrawal_status(withdrawal)
    return render(request, 'funding/founder_withdrawal_detail.html', {'withdrawal': withdrawal})


@login_required
def founder_withdrawals(request):
    """List all withdrawal requests for the current founder."""
    if request.user.user_type != 'founder':
        messages.error(request, 'Only founders can view withdrawals.')
        return redirect('accounts:dashboard')

    status_filter = request.GET.get('status', '')
    withdrawals = FounderWithdrawalRequest.objects.filter(founder=request.user)

    if status_filter:
        withdrawals = withdrawals.filter(status=status_filter)

    stats = {
        'total_withdrawn_usd': FounderWithdrawalRequest.objects.filter(
            founder=request.user, status='completed'
        ).aggregate(total=Sum('amount_usd'))['total'] or Decimal('0'),
        'pending_count': FounderWithdrawalRequest.objects.filter(
            founder=request.user, status__in=['pending', 'approved', 'processing']
        ).count(),
        'completed_count': FounderWithdrawalRequest.objects.filter(
            founder=request.user, status='completed'
        ).count(),
    }

    # Ventures the founder can withdraw from, with totals precomputed
    raw_ventures = Project.objects.filter(
        creator=request.user,
        listing_type='venture',
        status='approved',
    ).order_by('title')
    venture_projects = [
        {
            'project': p,
            'total': p.total_investment_raised + p.srt_raised_usd,
            'available': FounderWithdrawalRequest.get_available_amount(p),
        }
        for p in raw_ventures
    ]

    paginator = Paginator(withdrawals, 15)
    page = request.GET.get('page', 1)
    withdrawals = paginator.get_page(page)

    context = {
        'withdrawals': withdrawals,
        'stats': stats,
        'current_status': status_filter,
        'venture_projects': venture_projects,
    }
    return render(request, 'funding/founder_withdrawals.html', context)


@login_required
def cancel_founder_withdrawal(request, reference):
    """Cancel a pending withdrawal request."""
    withdrawal = get_object_or_404(
        FounderWithdrawalRequest,
        reference=reference,
        founder=request.user,
        status='pending',
    )
    if withdrawal.cancel():
        messages.success(request, 'Withdrawal request cancelled.')
    else:
        messages.error(request, 'Unable to cancel this request.')
    return redirect('funding:founder_withdrawals')


# ============================================
# STAFF: PAYSTACK TRANSFER STATUS CHECKS
# ============================================

def _staff_only(request):
    if not request.user.is_staff:
        messages.error(request, 'You do not have permission to access that page.')
        return redirect('accounts:dashboard')
    return None


@login_required
def staff_founder_withdrawals(request):
    """Staff page listing founder withdrawals still in flight, with a button to
    check their Paystack transfers now."""
    denied = _staff_only(request)
    if denied:
        return denied

    in_flight = FounderWithdrawalRequest.objects.filter(
        status__in=['approved', 'processing']
    ).select_related('founder', 'project').order_by('transfer_initiated_at', 'created_at')
    recently_completed = FounderWithdrawalRequest.objects.filter(
        status='completed'
    ).select_related('founder', 'project').order_by('-completed_at')[:10]

    context = {
        'in_flight': in_flight,
        'processing_count': in_flight.filter(status='processing').count(),
        'recently_completed': recently_completed,
    }
    return render(request, 'funding/staff_founder_withdrawals.html', context)


@login_required
@require_POST
def staff_sync_founder_withdrawals(request):
    """Check one (?reference=) or all processing withdrawals with Paystack."""
    denied = _staff_only(request)
    if denied:
        return denied

    reference = request.POST.get('reference')
    if reference:
        wr = get_object_or_404(FounderWithdrawalRequest, reference=reference)
        outcome, msg = sync_withdrawal_status(wr)
        level = {'completed': messages.SUCCESS, 'failed': messages.WARNING, 'error': messages.ERROR}.get(outcome, messages.INFO)
        messages.add_message(request, level, f'{wr.reference}: {msg}')
    else:
        s = sync_processing_withdrawals()
        messages.success(
            request,
            f"Checked {s['checked']} withdrawal(s): {s['completed']} completed, {s['failed']} failed, "
            f"{s['pending']} still pending, {s['error']} error(s)."
        )
        for r in s['results']:
            if r['outcome'] in ('failed', 'error'):
                messages.warning(request, f"{r['reference']}: {r['message']}")
    return redirect('funding:staff_founder_withdrawals')


@csrf_exempt
@require_POST
def api_sync_founder_withdrawals(request):
    """Token-authenticated endpoint for scripts/check_founder_withdrawals.js.
    Expects header  Authorization: Bearer <WITHDRAWAL_SYNC_TOKEN>."""
    expected = settings.WITHDRAWAL_SYNC_TOKEN
    supplied = request.headers.get('Authorization', '').removeprefix('Bearer ').strip()
    if not expected or not hmac.compare_digest(supplied, expected):
        return JsonResponse({'error': 'unauthorized'}, status=401)
    return JsonResponse(sync_processing_withdrawals())
