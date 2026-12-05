"""
Founder withdrawals now live in one place (FounderWithdrawalRequest). Copy every
SRT venture withdrawal (srt.VentureTokenWithdrawal) across, keeping its reference,
status, bank details and payout amount, so admins can action the ones still open.

The original rows are left in srt_venturetokenwithdrawal untouched as a record.
"""

from decimal import ROUND_HALF_UP, Decimal

from django.db import migrations

NGN_PER_SRT = Decimal("2000")
NGN_PER_USD = Decimal("1600")
FEE_RATE = Decimal("0.04")  # venture SRT withdrawals were always charged 4%


def copy_venture_withdrawals(apps, schema_editor):
    from apps.srt.models import TokenWithdrawal
    from apps.srt.paystack_utils import get_bank_code

    VentureTokenWithdrawal = apps.get_model("srt", "VentureTokenWithdrawal")
    FounderWithdrawalRequest = apps.get_model("funding", "FounderWithdrawalRequest")
    bank_names = dict(TokenWithdrawal.ALL_BANK_CHOICES)
    existing = set(FounderWithdrawalRequest.objects.values_list("reference", flat=True))

    for vtw in VentureTokenWithdrawal.objects.all():
        if vtw.reference in existing:
            continue
        amount_usd = (vtw.tokens * NGN_PER_SRT / NGN_PER_USD).quantize(
            Decimal("0.01"), rounding=ROUND_HALF_UP
        )
        fee_usd = (amount_usd * FEE_RATE).quantize(
            Decimal("0.01"), rounding=ROUND_HALF_UP
        )
        note = f"[Moved from SRT venture withdrawal: {vtw.tokens:,.2f} SRT]"
        fwr = FounderWithdrawalRequest.objects.create(
            project_id=vtw.project_id,
            founder_id=vtw.founder_id,
            amount_usd=amount_usd,
            fee_rate=FEE_RATE,
            fee_usd=fee_usd,
            fee_ngn=vtw.fee,
            amount_ngn=vtw.amount_ngn,
            bank_name=bank_names.get(vtw.bank_name, vtw.bank_name),
            bank_code=get_bank_code(vtw.bank_name) or "",
            account_number=vtw.account_number,
            account_name=vtw.account_name,
            status=vtw.status,
            reference=vtw.reference,
            admin_notes=f"{note}\n{vtw.admin_notes}".strip(),
            processed_by_id=vtw.processed_by_id,
            payment_reference=vtw.payment_reference,
            paystack_transfer_code=(
                vtw.payment_reference if vtw.status == "processing" else ""
            ),
            transfer_initiated_at=(
                vtw.processed_at if vtw.status == "processing" else None
            ),
            processed_at=vtw.processed_at,
            completed_at=vtw.completed_at,
        )
        # created_at is auto_now_add, so restore the original request date separately
        FounderWithdrawalRequest.objects.filter(pk=fwr.pk).update(
            created_at=vtw.created_at
        )


def remove_copies(apps, schema_editor):
    VentureTokenWithdrawal = apps.get_model("srt", "VentureTokenWithdrawal")
    FounderWithdrawalRequest = apps.get_model("funding", "FounderWithdrawalRequest")
    refs = VentureTokenWithdrawal.objects.values_list("reference", flat=True)
    FounderWithdrawalRequest.objects.filter(reference__in=list(refs)).delete()


class Migration(migrations.Migration):

    dependencies = [
        ("funding", "0005_founder_withdrawal_fee"),
        ("srt", "0006_tokenpurchaseintent"),
    ]

    operations = [
        migrations.RunPython(copy_venture_withdrawals, remove_copies),
    ]
