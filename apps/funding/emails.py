"""
Email notifications for founder withdrawal requests.
"""

from apps.core.email_templates import (
    ICONS,
    get_base_email_template,
    get_highlight_box,
    get_info_box,
    get_warning_box,
)
from apps.srt.email_utils import ADMIN_EMAILS, SITE_URL, send_email

ADMIN_QUEUE_URL = (
    f"{SITE_URL}/admin/funding/founderwithdrawalrequest/?status__exact=pending"
)


def _details(withdrawal):
    return [
        ("Reference", withdrawal.reference),
        ("Project", withdrawal.project.title),
        ("Amount Requested", f"${withdrawal.amount_usd:,.2f}"),
        (f"Fee ({withdrawal.fee_percent_display})", f"${withdrawal.fee_usd:,.2f}"),
        ("Amount to Pay", f"NGN {withdrawal.amount_ngn:,.2f}"),
        ("Date Requested", withdrawal.created_at.strftime("%B %d, %Y at %H:%M")),
    ]


def send_withdrawal_request_to_admin(withdrawal):
    """Tell admins a founder withdrawal is waiting for approval."""
    user = withdrawal.founder
    subject = f"[ADMIN] New Founder Withdrawal - NGN {withdrawal.amount_ngn:,.2f} by {user.email}"

    content = f"""
    <p style="margin: 0 0 25px 0; font-size: 16px; line-height: 1.7; color: #4a5568; text-align: center;">
        A new founder withdrawal request requires your attention.
    </p>
    """
    content += get_highlight_box(
        "Amount to Pay", f"NGN {withdrawal.amount_ngn:,.2f}", "#dc2626"
    )
    content += get_info_box(
        "Withdrawal Details",
        [
            ("Founder", user.get_full_name() or user.email),
            ("Email", user.email),
        ]
        + _details(withdrawal),
        "#dc2626",
    )
    content += get_info_box(
        "Bank Details for Payment",
        [
            ("Bank", withdrawal.bank_name),
            ("Account Number", f"<strong>{withdrawal.account_number}</strong>"),
            ("Account Name", f"<strong>{withdrawal.account_name}</strong>"),
        ],
        "#dc2626",
    )
    content += get_warning_box(
        "<strong>Action Required:</strong> Approve and initiate the Paystack transfer under "
        "Funding → Founder Withdrawal Requests in the admin panel."
    )

    html_content = get_base_email_template(
        title="New Founder Withdrawal Request",
        subtitle="Action Required",
        content=content,
        button_text="Process in Admin",
        button_url=ADMIN_QUEUE_URL,
        header_color="#dc2626",
        icon=ICONS["warning"],
        footer_text="This is an automated admin notification.",
    )

    lines = "\n".join(f"- {label}: {value}" for label, value in _details(withdrawal))
    text_content = f"""
[ADMIN] New Founder Withdrawal Request - Action Required

- Founder: {user.get_full_name() or user.email} ({user.email})
{lines}
- Bank: {withdrawal.bank_name} / {withdrawal.account_number} / {withdrawal.account_name}

Process in admin: {ADMIN_QUEUE_URL}
    """
    return send_email(subject, html_content, text_content, ADMIN_EMAILS)


def send_withdrawal_request_to_founder(withdrawal):
    """Confirm to the founder that their withdrawal request was received."""
    user = withdrawal.founder
    user_name = user.first_name or user.email
    detail_url = f"{SITE_URL}/funding/withdrawals/{withdrawal.reference}/"
    subject = f"Withdrawal Request Received - {withdrawal.reference}"

    content = f"""
    <p style="margin: 0 0 25px 0; font-size: 16px; line-height: 1.7; color: #4a5568; text-align: center;">
        Hi <strong style="color: #1a1a2e;">{user_name}</strong>, we've received your withdrawal request.
        Our team will review it and send the funds to your bank account.
    </p>
    """
    content += get_info_box("Withdrawal Details", _details(withdrawal))

    html_content = get_base_email_template(
        title="Withdrawal Request Received",
        subtitle=withdrawal.reference,
        content=content,
        button_text="Track Withdrawal",
        button_url=detail_url,
    )

    lines = "\n".join(f"- {label}: {value}" for label, value in _details(withdrawal))
    text_content = f"""
Withdrawal Request Received - StartUpRipple

Hi {user_name},

We've received your withdrawal request. Our team will review it and send the funds to your bank account.

{lines}

Track your withdrawal: {detail_url}
    """
    return send_email(subject, html_content, text_content, [user.email])
