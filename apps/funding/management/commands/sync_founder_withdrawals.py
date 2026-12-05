"""
Check every 'processing' founder withdrawal against Paystack and move it to
completed once the transfer has succeeded (or back to approved if it failed).

The agency Paystack account's webhook can't be pointed at this app, so this
polling is what moves founder withdrawals from processing to completed.

Run from cron, e.g. every 6 hours:
    0 */6 * * * /path/to/env/bin/python /path/to/manage.py sync_founder_withdrawals
(or use scripts/check_founder_withdrawals.js, which calls the same logic over HTTP)
"""

from django.core.management.base import BaseCommand

from apps.funding.paystack_transfer import sync_processing_withdrawals


class Command(BaseCommand):
    help = (
        "Verify processing founder withdrawals with Paystack and mark completed ones."
    )

    def handle(self, *args, **options):
        summary = sync_processing_withdrawals()

        if not summary["checked"]:
            self.stdout.write(self.style.SUCCESS("No processing withdrawals to check."))
            return

        for r in summary["results"]:
            style = {
                "completed": self.style.SUCCESS,
                "failed": self.style.WARNING,
                "error": self.style.ERROR,
            }.get(r["outcome"], str)
            self.stdout.write(style(f"  {r['reference']}: {r['message']}"))

        msg = (
            f"\nDone. Checked: {summary['checked']}, Completed: {summary['completed']}, "
            f"Failed: {summary['failed']}, Still pending: {summary['pending']}, Errors: {summary['error']}."
        )
        self.stdout.write(
            (self.style.SUCCESS if not summary["error"] else self.style.WARNING)(msg)
        )
