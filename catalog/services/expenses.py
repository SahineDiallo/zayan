"""Shared logic for turning a recurring Expense template into that period's
actual dated spend — used by both generate_recurring_expenses (cron) and
ExpenseViewSet.perform_create (so a template due today shows up in this
month's total immediately, instead of a vendor seeing nothing until cron
next runs)."""
from django.utils import timezone

from catalog.models import Expense, ExpenseRecurrence


def advance_due_date(date, recurrence):
    if recurrence == ExpenseRecurrence.DAILY:
        return date + timezone.timedelta(days=1)
    if recurrence == ExpenseRecurrence.WEEKLY:
        return date + timezone.timedelta(days=7)
    if recurrence == ExpenseRecurrence.MONTHLY:
        month = date.month + 1
        year = date.year + (1 if month > 12 else 0)
        month = month if month <= 12 else 1
        day = min(date.day, 28)  # avoids Feb/30-day overflow; good enough for a due-date marker
        return date.replace(year=year, month=month, day=day)
    return date


def generate_occurrence(template):
    """Creates the dated Expense for `template`'s current next_due_date and
    advances the template to the following period. Caller is responsible
    for checking is_active/next_due_date is actually due first."""
    occurrence = Expense.objects.create(
        vendor=template.vendor,
        category=template.category,
        label=template.label,
        amount=template.amount,
        date=template.next_due_date,
        staff_member=template.staff_member,
        recurrence=ExpenseRecurrence.NONE,
        generated_from=template,
    )
    template.next_due_date = advance_due_date(template.next_due_date, template.recurrence)
    template.save(update_fields=["next_due_date"])
    return occurrence


def generate_due_occurrences_for(template):
    """Catches a template up to today — fires generate_occurrence once per
    period it's behind (e.g. a monthly template left untouched for 3 months
    generates all 3 missed occurrences, not just the most recent), returning
    the list of created Expense rows. Called right after creating a new
    recurring template whose first due date is already <= today, so it
    shows up in the vendor's totals immediately instead of waiting for the
    next cron run."""
    today = timezone.localdate()
    created = []
    guard = 0
    while template.is_active and template.next_due_date and template.next_due_date <= today:
        created.append(generate_occurrence(template))
        guard += 1
        if guard > 366:  # safety valve against a misconfigured recurrence looping forever
            break
    return created
