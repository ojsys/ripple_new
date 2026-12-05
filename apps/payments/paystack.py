"""
Thin Paystack client for starting transactions and refunds.

Confirmation always happens by verifying the transaction on the callback (the Paystack
account is shared, so this app can't rely on webhooks). Transfers and verification for SRT
live in apps/srt/paystack_utils.py.
"""

import logging

import requests
from django.conf import settings

logger = logging.getLogger(__name__)

API = "https://api.paystack.co"


class PaystackError(Exception):
    """A user-presentable payment error."""


def _headers():
    secret = getattr(settings, "PAYSTACK_SECRET_KEY", "")
    if not secret:
        raise PaystackError("Payment system is not configured. Please contact support.")
    return {"Authorization": f"Bearer {secret}", "Content-Type": "application/json"}


def _post(path, payload, fail_prefix):
    try:
        response = requests.post(
            f"{API}{path}", json=payload, headers=_headers(), timeout=30
        )
    except requests.exceptions.Timeout:
        raise PaystackError("Payment service timed out. Please try again.")
    except requests.exceptions.RequestException:
        raise PaystackError("Connection error. Please try again.")

    try:
        result = response.json() if response.text else {}
    except ValueError:
        result = {}
    if response.status_code in (200, 201) and result.get("status"):
        return result.get("data") or {}

    message = result.get("message") or f"Status {response.status_code}"
    logger.error(f"Paystack {path} failed ({response.status_code}): {message}")
    raise PaystackError(f"{fail_prefix}: {message}")


def initialize_transaction(
    *, email, amount_kobo, reference, callback_url, metadata=None
):
    """Start a checkout. Returns Paystack's data dict (authorization_url, access_code, reference)."""
    return _post(
        "/transaction/initialize",
        {
            "email": email,
            "amount": int(amount_kobo),
            "reference": reference,
            "callback_url": callback_url,
            "metadata": metadata or {},
        },
        "Payment error",
    )


def refund_transaction(*, reference, amount_kobo):
    return _post(
        "/refund",
        {"transaction": reference, "amount": int(amount_kobo)},
        "Refund error",
    )
