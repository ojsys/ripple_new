from django.core.management.base import BaseCommand
from django.utils import timezone

from apps.srt.models import VentureInvestment
from apps.srt.services import mature


class Command(BaseCommand):
    help = "Process matured investments and credit returns to partner accounts"

    def add_arguments(self, parser):
        parser.add_argument(
            "--dry-run",
            action="store_true",
            help="Show what would be processed without making changes",
        )

    def handle(self, *args, **options):
        dry_run = options["dry_run"]
        today = timezone.now().date()

        # Find all matured investments that are still active
        matured_investments = VentureInvestment.objects.filter(
            status="active", maturity_date__lte=today
        ).select_related("partner", "account", "venture", "project")

        if not matured_investments.exists():
            self.stdout.write(self.style.SUCCESS("No matured investments to process."))
            return

        self.stdout.write(
            f"Found {matured_investments.count()} matured investment(s) to process."
        )

        processed_count = 0
        error_count = 0

        for investment in matured_investments:
            try:
                if dry_run:
                    self.stdout.write(
                        f"  [DRY RUN] Would process: {investment.reference} - "
                        f"{investment.tokens_invested} SRT invested, "
                        f"{investment.expected_return} SRT expected return"
                    )
                    continue

                # Unlocks the principal and credits only the profit (see apps.srt.services).
                actual_return = mature(investment)
                if actual_return is None:
                    continue
                processed_count += 1
                self.stdout.write(
                    self.style.SUCCESS(
                        f"  Processed: {investment.reference} - "
                        f"Returned {actual_return:.2f} SRT to {investment.account.partner.email}"
                    )
                )

            except Exception as e:
                error_count += 1
                self.stdout.write(
                    self.style.ERROR(
                        f"  Error processing {investment.reference}: {str(e)}"
                    )
                )

        if dry_run:
            self.stdout.write(
                self.style.WARNING(
                    f"\n[DRY RUN] Would have processed {matured_investments.count()} investments."
                )
            )
        else:
            self.stdout.write(
                self.style.SUCCESS(
                    f"\nProcessed {processed_count} investments successfully. "
                    f"{error_count} error(s)."
                )
            )
