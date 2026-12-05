"""
SRT token business logic shared by the legacy views, the JSON API (apps.api) and the
management commands.

Accounting model (PartnerCapitalAccount):
  token_balance  – every token the partner owns, including tokens locked in investments
  locked_tokens  – the part of token_balance currently invested
  available      – token_balance − locked_tokens

Investing only moves tokens from available to locked. Getting tokens back out of an
investment must therefore *unlock* the principal and adjust token_balance by the
gain or loss only (profit at maturity, −penalty on early withdrawal). Adding the
whole payout to token_balance would count the principal twice.

Every balance change runs inside transaction.atomic() with the account row locked
(select_for_update), so two requests can't spend the same tokens.
"""

import uuid
from decimal import Decimal

from django.db import transaction
from django.db.models import Sum
from django.utils import timezone

from apps.funding.fees import NGN_PER_USD, gross_up_ngn
from apps.payments.paystack import PaystackError, initialize_transaction

from .models import (
    PartnerCapitalAccount,
    SRTTransaction,
    TokenPurchase,
    TokenPurchaseIntent,
    TokenWithdrawal,
    VentureInvestment,
)

TOKEN_RATE_NGN = Decimal("2000")  # 1 SRT = ₦2,000
MAX_TOKENS_PER_MONTH = 200
EARLY_WITHDRAWAL_PENALTY = Decimal("0.10")
WITHDRAWAL_FEE_RATE = Decimal("0.04")
MIN_WITHDRAWAL_TOKENS = Decimal("100")
OPEN_WITHDRAWAL_STATUSES = ("pending", "approved", "processing")


class SRTError(Exception):
    """A user-facing reason an SRT action can't go ahead."""


def is_partner(user):
    return user.is_authenticated and (
        user.user_type == "partner" or getattr(user, "is_srt_partner", False)
    )


def get_account(user):
    account, _ = PartnerCapitalAccount.objects.get_or_create(partner=user)
    return account


def _locked_account(user):
    get_account(user)
    return PartnerCapitalAccount.objects.select_for_update().get(partner=user)


def reserved_for_withdrawal(account):
    """Tokens in withdrawal requests not yet deducted (deduction happens on approval)."""
    return TokenWithdrawal.objects.filter(account=account, status="pending").aggregate(
        t=Sum("tokens")
    )["t"] or Decimal("0")


def spendable_tokens(account):
    """Available tokens minus those promised to a pending withdrawal."""
    return max(
        Decimal("0"), account.available_tokens - reserved_for_withdrawal(account)
    )


def _ref(prefix):
    return f"{prefix}-{uuid.uuid4().hex[:10].upper()}"


# ---------------------------------------------------------------- partnership


def become_partner(user):
    from apps.accounts.models import PartnerProfile

    if is_partner(user):
        return False
    user.is_srt_partner = True
    user.srt_partner_since = timezone.now()
    user.save(update_fields=["is_srt_partner", "srt_partner_since"])
    PartnerProfile.objects.get_or_create(
        user=user,
        defaults={
            "partner_id": f"SRT-{uuid.uuid4().hex[:8].upper()}",
            "accreditation_status": "pending",
        },
    )
    get_account(user)
    return True


# ---------------------------------------------------------------- buying tokens


def purchase_allowance(user):
    month_start = timezone.now().replace(
        day=1, hour=0, minute=0, second=0, microsecond=0
    )
    bought = (
        TokenPurchase.objects.filter(
            partner=user,
            status="successful",
            created_at__gte=month_start,
        ).aggregate(t=Sum("tokens"))["t"]
        or 0
    )
    bought = int(bought)
    return {
        "max": MAX_TOKENS_PER_MONTH,
        "purchased": bought,
        "remaining": max(0, MAX_TOKENS_PER_MONTH - bought),
    }


def token_quote(tokens):
    amount_ngn = Decimal(tokens) * TOKEN_RATE_NGN
    total = gross_up_ngn(amount_ngn)
    return {
        "tokens": int(tokens),
        "amount_ngn": amount_ngn,
        "fee_ngn": total - amount_ngn,
        "total_ngn": total,
    }


def _unique_reference():
    while True:
        reference = f"SRT-{uuid.uuid4().hex[:12].upper()}"
        if not (
            TokenPurchase.objects.filter(paystack_reference=reference).exists()
            or TokenPurchaseIntent.objects.filter(paystack_reference=reference).exists()
        ):
            return reference


def start_token_purchase(*, user, tokens, callback_url):
    """
    Record a TokenPurchaseIntent and start a Paystack checkout. Tokens are credited
    only once Paystack confirms the payment (see views.finalize_successful_purchase).
    Returns the authorization URL. Raises SRTError / PaystackError.
    """
    try:
        tokens = int(tokens)
    except (TypeError, ValueError):
        raise SRTError("Enter a whole number of tokens.")
    remaining = purchase_allowance(user)["remaining"]
    if remaining <= 0:
        raise SRTError(
            f"You have reached your monthly limit of {MAX_TOKENS_PER_MONTH} SRT. Please try again next month."
        )
    if tokens < 1:
        raise SRTError("Buy at least 1 token.")
    if tokens > remaining:
        raise SRTError(f"You can buy up to {remaining} more tokens this month.")

    q = token_quote(tokens)
    intent = TokenPurchaseIntent.objects.create(
        partner=user,
        account=get_account(user),
        package=None,
        tokens=Decimal(tokens),
        bonus_tokens=Decimal("0"),
        amount_ngn=q["amount_ngn"],
        amount_usd=q["amount_ngn"] / NGN_PER_USD,
        paystack_reference=_unique_reference(),
    )
    # The Paystack account is shared with other apps, so a reference can clash; retry with a fresh one.
    for attempt in range(3):
        try:
            data = initialize_transaction(
                email=user.email,
                amount_kobo=int(q["total_ngn"] * 100),
                reference=intent.paystack_reference,
                callback_url=callback_url,
                metadata={"intent_id": intent.id, "tokens": str(tokens)},
            )
            return data["authorization_url"]
        except PaystackError as e:
            if "duplicate" in str(e).lower() and attempt < 2:
                intent.paystack_reference = _unique_reference()
                intent.save(update_fields=["paystack_reference"])
                continue
            intent.delete()
            raise


# ---------------------------------------------------------------- investing


def invest(*, user, project, amount):
    """Lock `amount` SRT into a venture. Returns the VentureInvestment. Raises SRTError."""
    from apps.projects.models import Project

    amount = Decimal(str(amount))
    with transaction.atomic():
        project = Project.objects.select_for_update().get(pk=project.pk)
        ok, message = project.can_invest_srt(amount)
        if not ok:
            raise SRTError(message)
        account = _locked_account(user)
        spendable = spendable_tokens(account)
        if amount > spendable:
            raise SRTError(
                f"Not enough tokens. You have {spendable:,.2f} SRT available."
            )
        investment = VentureInvestment.objects.create(
            partner=user,
            project=project,
            account=account,
            tokens_invested=amount,
            status="active",
        )
        account.invest_tokens(
            amount, project=project, description=f"Investment in {project.title}"
        )
        project.srt_amount_raised += amount
        project.save(update_fields=["srt_amount_raised"])
    return investment


def early_withdrawal_quote(investment, amount=None):
    amount = investment.tokens_invested if amount is None else Decimal(str(amount))
    penalty = (amount * EARLY_WITHDRAWAL_PENALTY).quantize(Decimal("0.01"))
    return {"amount": amount, "penalty": penalty, "returned": amount - penalty}


def withdraw_early(*, investment, amount=None, reason="", notes=""):
    """
    Pull tokens out of an active investment before maturity, minus the penalty.
    `amount=None` withdraws everything. Returns the quote dict. Raises SRTError.
    """
    with transaction.atomic():
        investment = (
            VentureInvestment.objects.select_for_update()
            .select_related("project", "venture")
            .get(pk=investment.pk)
        )
        if investment.status != "active":
            raise SRTError("Only active investments can be withdrawn early.")
        full = amount is None or Decimal(str(amount)) >= investment.tokens_invested
        if not full and Decimal(str(amount)) <= 0:
            raise SRTError("Enter an amount to withdraw.")
        q = early_withdrawal_quote(investment, None if full else amount)

        account = PartnerCapitalAccount.objects.select_for_update().get(
            pk=investment.account_id
        )
        account.locked_tokens -= q["amount"]
        account.token_balance -= q[
            "penalty"
        ]  # the principal was never deducted, only locked
        account.save(update_fields=["locked_tokens", "token_balance", "updated_at"])

        target = investment.investment_target
        label = "Early withdrawal" if full else "Partial withdrawal"
        note = f'{label} of {q["amount"]} SRT. Reason: {reason}. {notes}'.strip()
        if full:
            investment.status = "withdrawn"
            investment.actual_return = q["returned"]
            investment.notes = note
            investment.save(
                update_fields=["status", "actual_return", "notes", "updated_at"]
            )
        else:
            investment.tokens_invested -= q["amount"]
            investment.notes = note
            investment.save()  # recalculates expected_return for the smaller principal

        if investment.project_id:
            target.srt_amount_raised = max(
                Decimal("0"), target.srt_amount_raised - q["amount"]
            )
            target.save(update_fields=["srt_amount_raised"])
        elif investment.venture_id:
            target.amount_raised = max(Decimal("0"), target.amount_raised - q["amount"])
            target.save(update_fields=["amount_raised"])

        SRTTransaction.objects.create(
            account=account,
            transaction_type="return",
            amount=q["returned"],
            balance_after=account.token_balance,
            venture=investment.venture,
            project=investment.project,
            reference=_ref("EW" if full else "PW"),
            description=f'{label} from {target.title if target else "investment"} '
            f'({int(EARLY_WITHDRAWAL_PENALTY * 100)}% penalty: {q["penalty"]} SRT)',
        )
    return q


def mature(investment):
    """Settle a matured investment: unlock the principal and credit the profit."""
    with transaction.atomic():
        investment = (
            VentureInvestment.objects.select_for_update()
            .select_related("project", "venture")
            .get(pk=investment.pk)
        )
        if investment.status != "active":
            return None
        actual_return = investment.expected_return
        profit = actual_return - investment.tokens_invested
        investment.status = "matured"
        investment.actual_return = actual_return
        investment.save(update_fields=["status", "actual_return", "updated_at"])

        account = PartnerCapitalAccount.objects.select_for_update().get(
            pk=investment.account_id
        )
        account.locked_tokens -= investment.tokens_invested
        account.token_balance += profit
        account.total_tokens_earned += profit
        account.save(
            update_fields=[
                "locked_tokens",
                "token_balance",
                "total_tokens_earned",
                "updated_at",
            ]
        )

        target = investment.investment_target
        SRTTransaction.objects.create(
            account=account,
            transaction_type="return",
            amount=actual_return,
            balance_after=account.token_balance,
            venture=investment.venture,
            project=investment.project,
            reference=_ref("MAT"),
            description=f'Investment matured: {target.title if target else "investment"} '
            f"(Principal: {investment.tokens_invested:.2f} SRT, Profit: {profit:.2f} SRT)",
        )
    return actual_return


# ---------------------------------------------------------------- cashing out


def withdrawal_quote(tokens):
    tokens = Decimal(str(tokens))
    gross = tokens * TOKEN_RATE_NGN
    fee = gross * WITHDRAWAL_FEE_RATE
    return {
        "tokens": tokens,
        "gross_ngn": gross,
        "fee_ngn": fee,
        "net_ngn": gross - fee,
    }


def request_withdrawal(form, *, user):
    """
    Save a validated WithdrawalForm. One open request at a time; tokens are deducted
    when staff approve it (TokenWithdrawal.approve). Raises SRTError.
    """
    from .email_utils import (
        send_withdrawal_request_to_admin,
        send_withdrawal_request_to_user,
    )

    with transaction.atomic():
        account = _locked_account(user)
        if TokenWithdrawal.objects.filter(
            partner=user, status__in=OPEN_WITHDRAWAL_STATUSES
        ).exists():
            raise SRTError(
                "You already have a withdrawal in progress. Please wait for it to be processed."
            )
        tokens = form.cleaned_data["tokens"]
        if tokens > spendable_tokens(account):
            raise SRTError(
                f"Not enough tokens. You have {spendable_tokens(account):,.2f} SRT available."
            )
        withdrawal = form.save(commit=False)
        withdrawal.partner = user
        withdrawal.account = account
        withdrawal.save()
    send_withdrawal_request_to_user(withdrawal)
    send_withdrawal_request_to_admin(withdrawal)
    return withdrawal


# ------------------------------------------------------------------ staff: unconfirmed purchases
# The Paystack account is shared and sends no webhooks, so payments are confirmed by
# asking Paystack about the reference. Nothing is credited without that check.

UNPAID_PAYSTACK_STATUSES = {"failed", "abandoned", "reversed", "not_found"}


def staff_confirm_intent(intent):
    """Verify one unconfirmed purchase with Paystack and credit it if paid. Returns (level, message)."""
    from .paystack_utils import verify_transaction
    from .views import finalize_successful_purchase

    status, error = verify_transaction(intent.paystack_reference)
    if error:
        return "error", f"Could not reach Paystack to verify this payment: {error}"
    if status != "success":
        return (
            "error",
            f"Paystack does not report this payment as successful (status: {status}). Tokens were not credited.",
        )
    try:
        purchase, credited = finalize_successful_purchase(intent.paystack_reference)
    except Exception as exc:  # surfaced to staff; the intent stays for another try
        return "error", f"Error crediting tokens: {exc}"
    if not credited:
        return "info", "This purchase has already been processed."
    return "success", (
        f"Confirmed. {purchase.total_tokens} SRT credited to "
        f"{purchase.partner.get_full_name() or purchase.partner.username} ({purchase.paystack_reference})."
    )


def staff_clean_up_intents():
    """
    Verify every unconfirmed purchase with Paystack. Paid ones are credited; ones Paystack
    reports as failed, abandoned, reversed or unknown are deleted; anything else (still
    pending, or Paystack unreachable) is left alone. Returns counts.
    """
    import logging

    from .paystack_utils import verify_transaction
    from .views import finalize_successful_purchase

    deleted = credited = skipped = 0
    for intent in TokenPurchaseIntent.objects.all():
        status, error = verify_transaction(intent.paystack_reference)
        if error:
            skipped += 1
        elif status == "success":
            try:
                _, was_credited = finalize_successful_purchase(
                    intent.paystack_reference
                )
                credited += int(was_credited)
            except Exception:
                logging.getLogger(__name__).exception(
                    "Failed to credit intent %s during cleanup",
                    intent.paystack_reference,
                )
                skipped += 1
        elif status in UNPAID_PAYSTACK_STATUSES:
            intent.delete()
            deleted += 1
        else:
            skipped += 1
    return {"deleted": deleted, "credited": credited, "skipped": skipped}


def clean_up_message(counts):
    parts = [f"Deleted {counts['deleted']} unsuccessful attempt(s)."]
    if counts["credited"]:
        parts.append(
            f"{counts['credited']} were actually successful and got credited instead."
        )
    if counts["skipped"]:
        parts.append(
            f"{counts['skipped']} left untouched (couldn't confirm as failed)."
        )
    return " ".join(parts)
