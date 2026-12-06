"""Recurring expense generation (run from cron, e.g. once a day):

  - for every active recurring Expense template (recurrence != NONE) whose
    next_due_date has arrived, create the actual dated spend for that period
    and roll next_due_date forward to the following period
  - dedup is the next_due_date field itself: a template only ever fires once
    its due date has passed, and firing immediately pushes that date into
    the future, so re-running the command the same day is a no-op — same
    persistent-field pattern as check_low_stock/send_weekly_digest (this
    command is a fresh process each cron run, so in-memory dedup wouldn't
    survive between invocations)

  Note: a template whose first next_due_date is already <= today when it's
  created gets its first occurrence generated immediately by the API (see
  catalog.services.expenses.generate_due_occurrences_for, called from
  ExpenseViewSet.perform_create) — this command is what keeps ongoing
  templates going after that.

    python manage.py generate_recurring_expenses
    python manage.py generate_recurring_expenses --dry-run
"""

from django.core.management.base import BaseCommand
from django.utils import timezone

from catalog.models import Expense, ExpenseRecurrence
from catalog.services.expenses import generate_occurrence
from vendors.plans import plan_config


class Command(BaseCommand):
    help = "Create the actual dated Expense for each recurring template due today or earlier."

    def add_arguments(self, parser):
        parser.add_argument("--dry-run", action="store_true")

    def handle(self, *args, **opts):
        dry = opts["dry_run"]
        today = timezone.localdate()
        generated = 0

        templates = Expense.objects.filter(
            is_active=True,
            next_due_date__lte=today,
        ).exclude(recurrence=ExpenseRecurrence.NONE)

        for template in templates.select_related("vendor"):
            # Sans la fonction Dépenses, la page est en lecture seule : le
            # modèle attend (sa date ne bouge pas) qu'une offre la contienne.
            if not plan_config(template.vendor.plan)["features"].get("expenses"):
                continue
            if dry:
                self.stdout.write(
                    f"[dry-run] would generate {template.label} ({template.amount} FCFA) "
                    f"for {template.vendor.name}, due {template.next_due_date}"
                )
                generated += 1
                continue

            generate_occurrence(template)
            generated += 1

        self.stdout.write(self.style.SUCCESS(f"Recurring expenses generated: {generated}"))
