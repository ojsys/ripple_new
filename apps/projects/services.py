"""
Donation and investment checkout logic shared by the legacy views and the JSON API.

Money conventions (unchanged from the original views):
- Amounts are entered in USD and converted at funding.fees.NGN_PER_USD.
- The payer covers Paystack's processing fee: the charge is grossed up so the project
  receives the full net amount (funding.fees.gross_up_ngn).
- A Donation/paid Investment only exists once the callback verifies the payment.
"""
import uuid
from decimal import Decimal

from django.utils import timezone

from apps.funding.fees import NGN_PER_USD, gross_up_ngn
from apps.funding.models import Investment, InvestorEscrowBalance
from apps.payments.paystack import PaystackError, initialize_transaction, refund_transaction

from .models import PaymentAttempt

MIN_AMOUNT_USD = Decimal('1')


def quote(amount_usd):
    """What the payer is charged for `amount_usd`, in NGN."""
    net_ngn = int(Decimal(str(amount_usd)) * NGN_PER_USD)
    total_ngn = int(gross_up_ngn(Decimal(net_ngn)))
    return {'amount_usd': Decimal(str(amount_usd)), 'amount_ngn': net_ngn, 'fee_ngn': total_ngn - net_ngn, 'total_ngn': total_ngn}


def donation_blocker(project):
    """Reason a project can't take donations right now, or None."""
    if project.status != 'approved':
        return 'This project is not yet approved for funding. Please check back later.'
    if project.deadline < timezone.now():
        return 'This project has ended.'
    return None


def investment_blocker(project):
    if project.status != 'approved':
        return 'This project is not yet approved for investment. Please check back later.'
    return None


def start_donation(*, project, user, amount, reward, message, is_anonymous, callback_url):
    """Record a PaymentAttempt and open a Paystack checkout. Returns (attempt, authorization_url)."""
    q = quote(amount)
    attempt = PaymentAttempt.objects.create(
        project=project,
        user=user,
        amount=amount,
        amount_ngn=q['amount_ngn'],  # net donation amount
        reward=reward,
        message=message,
        is_anonymous=is_anonymous,
        paystack_reference=f"DON-{uuid.uuid4().hex[:16].upper()}",
        status='pending',
    )
    try:
        data = initialize_transaction(
            email=user.email,
            amount_kobo=q['total_ngn'] * 100,  # grossed-up amount
            reference=attempt.paystack_reference,
            callback_url=callback_url,
            metadata={'payment_attempt_id': attempt.id, 'project_id': project.id},
        )
    except PaystackError as e:
        attempt.status = 'failed'
        attempt.error_message = str(e)
        attempt.save(update_fields=['status', 'error_message', 'updated_at'])
        raise
    return attempt, data['authorization_url']


def start_investment(*, investment, project, user, callback_url):
    """
    Save an unsaved Investment (from InvestmentForm) as awaiting payment and open a Paystack
    checkout. Returns (investment, authorization_url).
    """
    q = quote(investment.amount)
    investment.project = project
    investment.investor = user
    investment.status = 'pending_payment'
    investment.payment_status = 'unpaid'
    investment.amount_ngn = q['amount_ngn']  # net investment amount
    investment.paystack_reference = f"INVEST-{uuid.uuid4().hex[:14].upper()}"
    investment.save()
    try:
        data = initialize_transaction(
            email=user.email,
            amount_kobo=q['total_ngn'] * 100,
            reference=investment.paystack_reference,
            callback_url=callback_url,
            metadata={'investment_id': investment.id, 'project_id': project.id, 'payment_type': 'investment'},
        )
    except PaystackError:
        investment.status = 'failed'
        investment.save()
        raise
    return investment, data['authorization_url']


def request_refund(investment):
    """Refund a rejected investment through Paystack. Raises PaystackError or ValueError."""
    if investment.status != 'rejected':
        raise ValueError('Only rejected investments can be refunded.')
    refund_transaction(reference=investment.paystack_reference, amount_kobo=investment.amount_ngn * 100)
    investment.status = 'refund_requested'
    investment.payment_status = 'refund_requested'
    investment.save()
    try:
        InvestorEscrowBalance.objects.get(investor=investment.investor).debit(investment.amount)
    except (InvestorEscrowBalance.DoesNotExist, ValueError):
        pass
    return investment


__all__ = [
    'Investment', 'MIN_AMOUNT_USD', 'PaystackError', 'donation_blocker', 'investment_blocker',
    'quote', 'request_refund', 'start_donation', 'start_investment',
]
