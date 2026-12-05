"""
Paystack Transfer API integration for founder withdrawal payouts.

Flow:
  1. fetch_banks()               – list of Nigerian banks from Paystack (cached 24h)
  2. resolve_account()           – verify account number and return account name
  3. create_transfer_recipient() – register bank account with Paystack
  4. initiate_transfer()         – send money to the recipient
  5. verify_transfer()           – check transfer status
  6. process_withdrawal()        – full end-to-end payout for a withdrawal record
  7. sync_withdrawal_status()    – poll Paystack and complete/flag a processing withdrawal

The agency Paystack account's webhook can't be pointed at this app, so
processing withdrawals are moved to completed by polling (sync_withdrawal_status),
driven by the sync_founder_withdrawals command, the staff page, or scripts/check_founder_withdrawals.js.
"""

from decimal import Decimal

import requests
from django.conf import settings
from django.core.cache import cache
from django.utils import timezone

PAYSTACK_BASE = "https://api.paystack.co"
BANKS_CACHE_KEY = "paystack_ngn_banks"
BANKS_CACHE_TTL = 60 * 60 * 24  # 24 hours


def _headers():
    return {
        "Authorization": f"Bearer {settings.PAYSTACK_SECRET_KEY}",
        "Content-Type": "application/json",
    }


def fetch_banks():
    """
    Return list of Nigerian banks from Paystack as (code, name) tuples.
    Cached for 24 hours to avoid repeated API calls.
    """
    cached = cache.get(BANKS_CACHE_KEY)
    if cached is not None:
        return cached

    try:
        response = requests.get(
            f"{PAYSTACK_BASE}/bank",
            params={"currency": "NGN", "per_page": 200, "use_cursor": False},
            headers=_headers(),
            timeout=15,
        )
        data = response.json()
        if data.get("status") and data.get("data"):
            banks = sorted(
                [(b["code"], b["name"]) for b in data["data"]], key=lambda x: x[1]
            )
            cache.set(BANKS_CACHE_KEY, banks, BANKS_CACHE_TTL)
            return banks
    except Exception:
        pass

    return []


def resolve_account(account_number, bank_code):
    """
    Verify a bank account number and return the registered account name.
    Returns (account_name, error_message).
    """
    try:
        response = requests.get(
            f"{PAYSTACK_BASE}/bank/resolve",
            params={"account_number": account_number, "bank_code": bank_code},
            headers=_headers(),
            timeout=15,
        )
        data = response.json()
        if data.get("status") and data.get("data"):
            return data["data"].get("account_name", ""), None
        return None, data.get("message", "Could not resolve account")
    except Exception as e:
        return None, str(e)


def create_transfer_recipient(account_name, account_number, bank_code):
    """
    Register a bank account as a Paystack transfer recipient.
    Returns (recipient_code, error_message).
    """
    try:
        response = requests.post(
            f"{PAYSTACK_BASE}/transferrecipient",
            json={
                "type": "nuban",
                "name": account_name,
                "account_number": account_number,
                "bank_code": bank_code,
                "currency": "NGN",
            },
            headers=_headers(),
            timeout=30,
        )
        data = response.json()
        if data.get("status") and data.get("data"):
            return data["data"]["recipient_code"], None
        return None, data.get("message", "Failed to create transfer recipient")
    except Exception as e:
        return None, str(e)


def initiate_transfer(amount_ngn, recipient_code, reference, reason="Withdrawal"):
    """
    Initiate a Paystack transfer to an existing recipient.
    Returns (transfer_code, error_message).
    """
    try:
        amount_kobo = int(Decimal(str(amount_ngn)) * 100)
        response = requests.post(
            f"{PAYSTACK_BASE}/transfer",
            json={
                "source": "balance",
                "amount": amount_kobo,
                "recipient": recipient_code,
                "reason": reason,
                "reference": reference,
            },
            headers=_headers(),
            timeout=30,
        )
        data = response.json()
        if data.get("status") and data.get("data"):
            return data["data"].get("transfer_code", ""), None
        return None, data.get("message", "Failed to initiate transfer")
    except Exception as e:
        return None, str(e)


def verify_transfer(transfer_code):
    """
    Check the status of a Paystack transfer.
    Returns (status_string, error_message).
    """
    try:
        response = requests.get(
            f"{PAYSTACK_BASE}/transfer/{transfer_code}",
            headers=_headers(),
            timeout=15,
        )
        data = response.json()
        if data.get("status") and data.get("data"):
            return data["data"].get("status", "unknown"), None
        return None, data.get("message", "Could not verify transfer")
    except Exception as e:
        return None, str(e)


def verify_transfer_by_reference(reference):
    """
    Check the status of a Paystack transfer by our own reference.
    Returns (data_dict, error_message).
    """
    try:
        response = requests.get(
            f"{PAYSTACK_BASE}/transfer/verify/{reference}",
            headers=_headers(),
            timeout=15,
        )
        data = response.json()
        if data.get("status") and data.get("data"):
            return data["data"], None
        return None, data.get("message", "Could not verify transfer")
    except Exception as e:
        return None, str(e)


# Paystack transfer statuses that mean the money did not go out
TRANSFER_FAILED_STATUSES = ("failed", "reversed", "abandoned", "blocked", "rejected")


def sync_withdrawal_status(withdrawal):
    """
    Ask Paystack what happened to a 'processing' withdrawal's transfer and
    update the record:
      success           → completed (completed_at, payment_reference set)
      failed / reversed → back to approved with a note, so admin can retry
      otp               → left processing; note that the transfer needs OTP approval
      anything else     → left processing for the next check

    Returns (outcome, message) where outcome is one of
    'completed', 'failed', 'pending', 'error', 'skipped'.
    """
    if withdrawal.status != "processing":
        return "skipped", f"Status is {withdrawal.status}, not processing."

    data, err = verify_transfer_by_reference(withdrawal.reference)
    if err and withdrawal.paystack_transfer_code:
        # Fall back to the transfer code for transfers Paystack can't find by reference
        status, err = verify_transfer(withdrawal.paystack_transfer_code)
        data = {"status": status} if status else None
    if err:
        return "error", f"Could not verify transfer: {err}"

    status = (data.get("status") or "unknown").lower()
    transfer_code = data.get("transfer_code") or withdrawal.paystack_transfer_code

    if status == "success":
        withdrawal.mark_completed(
            None, payment_ref=transfer_code or withdrawal.reference
        )
        return "completed", "Paystack confirmed the transfer — marked completed."

    if status in TRANSFER_FAILED_STATUSES:
        reason = data.get("failures") or data.get("reason") or status
        note = f"[{timezone.now():%Y-%m-%d %H:%M}] Paystack transfer {status}: {reason}. Re-initiate the transfer to retry."
        withdrawal.status = "approved"
        withdrawal.admin_notes = (withdrawal.admin_notes + "\n" + note).strip()
        withdrawal.save(update_fields=["status", "admin_notes"])
        return (
            "failed",
            f"Paystack reports the transfer as {status} — moved back to approved.",
        )

    if status == "otp":
        return (
            "pending",
            "Transfer is waiting for OTP approval on the Paystack dashboard.",
        )

    return "pending", f'Paystack status is "{status}" — will check again later.'


def sync_processing_withdrawals():
    """
    Run sync_withdrawal_status over every processing founder withdrawal.
    Returns a summary dict with counts and per-withdrawal results.
    """
    from apps.funding.models import FounderWithdrawalRequest

    summary = {
        "checked": 0,
        "completed": 0,
        "failed": 0,
        "pending": 0,
        "error": 0,
        "results": [],
    }
    for wr in FounderWithdrawalRequest.objects.filter(
        status="processing"
    ).select_related("project"):
        outcome, message = sync_withdrawal_status(wr)
        summary["checked"] += 1
        summary[outcome] = summary.get(outcome, 0) + 1
        summary["results"].append(
            {"reference": wr.reference, "outcome": outcome, "message": message}
        )
    return summary


def get_bank_code(bank_name):
    """
    Look up the Paystack bank code for a given bank name.
    Returns the code string, or None if not found.
    """
    banks = fetch_banks()
    name_lower = bank_name.strip().lower()
    for code, name in banks:
        if name.lower() == name_lower:
            return code
    # Partial match fallback
    for code, name in banks:
        if name_lower in name.lower() or name.lower() in name_lower:
            return code
    return None


def process_withdrawal(withdrawal):
    """
    Full payout flow for a FounderWithdrawalRequest:
      1. Resolve bank code from bank name if not already stored
      2. Create Paystack transfer recipient (or reuse stored code)
      3. Initiate transfer
      4. Update withdrawal record

    Returns (success: bool, message: str).
    """
    # Step 1: ensure we have a bank code
    if not withdrawal.bank_code:
        code = get_bank_code(withdrawal.bank_name)
        if not code:
            return False, (
                f'Could not find Paystack bank code for "{withdrawal.bank_name}". '
                "Please update the bank name to match Paystack exactly, or enter the code manually."
            )
        withdrawal.bank_code = code
        withdrawal.save(update_fields=["bank_code"])

    # Step 2: get or create recipient
    if not withdrawal.paystack_recipient_code:
        recipient_code, err = create_transfer_recipient(
            account_name=withdrawal.account_name,
            account_number=withdrawal.account_number,
            bank_code=withdrawal.bank_code,
        )
        if err:
            return False, f"Paystack recipient error: {err}"
        withdrawal.paystack_recipient_code = recipient_code
        withdrawal.save(update_fields=["paystack_recipient_code"])

    # Step 3: initiate transfer
    transfer_code, err = initiate_transfer(
        amount_ngn=withdrawal.amount_ngn,
        recipient_code=withdrawal.paystack_recipient_code,
        reference=withdrawal.reference,
        reason=f"StartUpRipple withdrawal — {withdrawal.project.title}",
    )
    if err:
        return False, f"Paystack transfer error: {err}"

    # Step 4: update record
    withdrawal.paystack_transfer_code = transfer_code
    withdrawal.transfer_initiated_at = timezone.now()
    withdrawal.status = "processing"
    withdrawal.save(
        update_fields=["paystack_transfer_code", "transfer_initiated_at", "status"]
    )

    return True, f"Transfer initiated. Code: {transfer_code}"
