"""Remettre une boutique dans les places de son offre après un changement.

Rien n'est supprimé : les employés en trop sont suspendus (ils gardent leur
ligne, leurs droits et leur salaire), et redeviennent actifs quand la
boutique passe à une offre qui compte plus de places."""
from django.db import transaction
from django.utils import timezone

from vendors.models import VendorStaff, VendorStaffRole
from vendors.plans import plan_config


def _seats(plan):
    return plan_config(plan)["limits"].get("staff_seats")


@transaction.atomic
def apply_plan_limits(vendor, *, previous_plan=None):
    """Suspend les employés actifs au-delà des places de l'offre actuelle,
    derniers ajoutés d'abord. Si `previous_plan` compte moins de places que
    l'offre actuelle, réactive les suspendus dans la limite des places, les
    plus anciennement suspendus d'abord. La propriétaire n'est jamais touchée."""
    team = VendorStaff.objects.select_for_update().filter(vendor=vendor).exclude(role=VendorStaffRole.OWNER)
    active = team.filter(suspended_at__isnull=True)
    seats = _seats(vendor.plan)
    suspended = reactivated = 0

    if seats is not None:
        surplus = active.count() - seats
        if surplus > 0:
            ids = list(active.order_by("-created_at", "-pk").values_list("pk", flat=True)[:surplus])
            suspended = team.filter(pk__in=ids).update(suspended_at=timezone.now())

    if previous_plan is not None and _is_bigger(seats, _seats(previous_plan)):
        free = None if seats is None else seats - active.count()
        waiting = team.filter(suspended_at__isnull=False).order_by("suspended_at", "created_at", "pk")
        if free is None or free > 0:
            ids = list(waiting.values_list("pk", flat=True)[:free])
            reactivated = team.filter(pk__in=ids).update(suspended_at=None)

    return {"suspended": suspended, "reactivated": reactivated}


def _is_bigger(seats, previous_seats):
    """None = illimité."""
    if previous_seats is None:
        return False
    return seats is None or seats > previous_seats
