"""Delivery ops API — shared by the vendor dashboard and the Zayan staff
console. The backend scopes to the caller:

  * a vendor manages their own livreurs, deliveries and quartier defaults
  * Zayan staff see every vendor's deliveries + rosters (read-only on rosters),
    and can still assign / advance any delivery for oversight.

  GET/POST/PATCH/DELETE  /api/delivery/drivers/
  GET/POST/DELETE        /api/delivery/quartier-defaults/
  GET                    /api/delivery/deliveries/       ?status=&driver=&quartier=&vendor=&search=
  POST                   /api/delivery/deliveries/<pk>/assign/       {driver_id}
  POST                   /api/delivery/deliveries/<pk>/status/       {status, recipient_name?, ...}
  POST                   /api/delivery/deliveries/bulk-assign/       {delivery_ids: [], driver_id}
  GET                    /api/delivery/driver-stats/     ?vendor=
  GET                    /api/delivery/drivers/<pk>/releve/          ?start=&end=
  POST                   /api/delivery/drivers/<pk>/payer/           {amount, date, payment_method?, start, end}
  POST                   /api/delivery/deliveries/remit/             {delivery_ids: [], remitted}
  GET                    /api/delivery/comptes/          ?vendor=&start=&end=

La comptabilité des livreurs (relevé, paie, argent remis, comptes) demande le
droit Dépenses de la boutique.
"""

import logging
from datetime import date, timedelta
from decimal import Decimal, InvalidOperation

from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import Q, Sum
from django.utils import timezone
from rest_framework import status as http, viewsets
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from vendors.access import VendorPermission, has_vendor_access, permitted_vendor_ids
from vendors.plans import SubscriptionStatus
from vendors.models import Vendor, VendorStaffRole

from .models import (
    Delivery, DeliveryStatus, Driver, Expense, ExpenseCategory, ExpensePaymentMethod, VendorQuartierDefault,
)
from .ops_serializers import DeliverySerializer, DriverSerializer, QuartierDefaultSerializer
from .services import delivery as delivery_svc
from .services import driver_accounts
from .services.whatsapp import whatsapp_service

logger = logging.getLogger(__name__)


def _read_vendor_ids(user):
    """Vendors whose deliveries/rosters the user may VIEW (staff → all)."""
    return list(permitted_vendor_ids(user, VendorPermission.ORDERS))


def _write_vendor_ids(user):
    """Vendors the user may MANAGE livreurs / quartier defaults for — real
    vendor staff only (Zayan admins are read-only on rosters)."""
    if not user.is_authenticated:
        return []
    q = Q(staff__user=user, staff__role=VendorStaffRole.OWNER) | Q(
        staff__user=user, staff__can_manage_orders=True, staff__suspended_at__isnull=True
    )
    return list(
        Vendor.objects.filter(q)
        .exclude(subscription_status=SubscriptionStatus.PAST_DUE)
        .values_list("id", flat=True)
        .distinct()
    )


def _period(params):
    """(début, fin) depuis start/end (AAAA-MM-JJ) ; par défaut le mois en cours."""
    today = timezone.localdate()
    try:
        start = date.fromisoformat(str(params.get("start") or today.replace(day=1)))
        end = date.fromisoformat(str(params.get("end") or today))
    except ValueError:
        raise ValidationError({"detail": "Dates invalides (format AAAA-MM-JJ)."})
    if start > end:
        raise ValidationError({"detail": "La date de début est après la date de fin."})
    if (end - start).days > 366:
        raise ValidationError({"detail": "Choisissez une période d'un an au plus."})
    return start, end


def _require_expenses(user, vendor):
    if not has_vendor_access(user, vendor, VendorPermission.EXPENSES):
        raise PermissionDenied("Il faut le droit Dépenses de cette boutique.")


class DriverViewSet(viewsets.ModelViewSet):
    serializer_class = DriverSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        qs = Driver.objects.select_related("vendor").filter(
            vendor_id__in=_read_vendor_ids(self.request.user)
        )
        if self.request.query_params.get("active") in ("1", "true", "True"):
            qs = qs.filter(is_active=True)
        vendor = self.request.query_params.get("vendor")
        if vendor:
            qs = qs.filter(vendor_id=vendor)
        return qs

    def _resolve_write_vendor(self):
        writable = _write_vendor_ids(self.request.user)
        requested = self.request.data.get("vendor_id") or self.request.data.get("vendor")
        if requested:
            if str(requested) not in {str(v) for v in writable}:
                return None
            return Vendor.objects.filter(id=requested).first()
        if len(writable) == 1:
            return Vendor.objects.filter(id=writable[0]).first()
        return None

    def perform_create(self, serializer):
        vendor = self._resolve_write_vendor()
        if vendor is None:
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied("Précisez la boutique (vendor_id) et vos droits sur celle-ci.")
        serializer.save(vendor=vendor)

    def _guard_write(self, instance):
        if instance.vendor_id not in _write_vendor_ids(self.request.user):
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied("Vous ne gérez pas les livreurs de cette boutique.")

    @action(detail=True, methods=["post", "delete"])
    def access(self, request, pk=None):
        """Donner (POST) ou retirer (DELETE) l'accès du livreur à son espace."""
        from catalog.services import driver_access
        driver = self.get_object()
        self._guard_write(driver)
        if request.method == "DELETE":
            driver_access.revoke_access(driver)
            return Response({"has_access": False})
        try:
            password = driver_access.grant_access(driver)
        except driver_access.DriverAccessError as e:
            return Response({"detail": str(e)}, status=http.HTTP_400_BAD_REQUEST)
        login_url = "https://zayan-sn.com/connexion-employe"
        intro = f"Bonjour {driver.name}, {driver.vendor.name} vous donne accès à votre espace livreur sur Zayan."
        data = {"has_access": True}
        if password:
            data["temporary_password"] = password
            text = (
                f"{intro}\n\nConnectez-vous ici : {login_url}\n"
                f"Numéro : {driver.user.phone}\n"
                f"Mot de passe temporaire : {password}\n\n"
                f"Changez-le après votre première connexion."
            )
        else:
            text = f"{intro}\n\nConnectez-vous avec votre numéro et votre mot de passe habituel : {login_url}"
        try:
            # Le journal des envois masque le mot de passe.
            data["whatsapp_sent"] = whatsapp_service.send_text(driver.user.phone, text, secret=password)
        except Exception:  # noqa: BLE001
            data["whatsapp_sent"] = False
        return Response(data)

    @action(detail=True, methods=["get"])
    def releve(self, request, pk=None):
        driver = self.get_object()
        _require_expenses(request.user, driver.vendor)
        start, end = _period(request.query_params)
        return Response(driver_accounts.as_json(driver_accounts.statement(driver, start, end)))

    @action(detail=True, methods=["post"])
    def payer(self, request, pk=None):
        """Enregistre la paie du livreur comme une dépense « Livreurs »."""
        driver = self.get_object()
        _require_expenses(request.user, driver.vendor)
        start, end = _period(request.data)
        try:
            amount = Decimal(str(request.data.get("amount")))
        except (InvalidOperation, TypeError):
            raise ValidationError({"amount": "Montant invalide."})
        if not amount.is_finite() or amount <= 0 or amount >= Decimal("100000000"):
            raise ValidationError({"amount": "Le montant doit être positif."})
        try:
            day = date.fromisoformat(str(request.data.get("date") or timezone.localdate()))
        except ValueError:
            raise ValidationError({"date": "Date invalide (format AAAA-MM-JJ)."})
        method = request.data.get("payment_method") or ""
        if method and method not in ExpensePaymentMethod.values:
            raise ValidationError({"payment_method": "Moyen de paiement inconnu."})
        expense = Expense.objects.create(
            vendor=driver.vendor, category=ExpenseCategory.DRIVERS, driver=driver,
            amount=amount, date=day, payment_method=method,
            label=f"Paie {driver.name}, du {start:%d/%m/%Y} au {end:%d/%m/%Y}"[:150],
        )
        return Response({"id": expense.pk, "label": expense.label}, status=http.HTTP_201_CREATED)

    def perform_update(self, serializer):
        self._guard_write(serializer.instance)
        serializer.save()

    def perform_destroy(self, instance):
        self._guard_write(instance)
        instance.delete()


class QuartierDefaultViewSet(viewsets.ModelViewSet):
    serializer_class = QuartierDefaultSerializer
    permission_classes = [IsAuthenticated]
    http_method_names = ["get", "post", "delete", "options", "head"]

    def get_queryset(self):
        qs = VendorQuartierDefault.objects.select_related("driver").filter(
            vendor_id__in=_read_vendor_ids(self.request.user)
        )
        vendor = self.request.query_params.get("vendor")
        if vendor:
            qs = qs.filter(vendor_id=vendor)
        return qs

    def perform_create(self, serializer):
        from rest_framework.exceptions import PermissionDenied, ValidationError

        driver = serializer.validated_data["driver"]
        if driver.vendor_id not in _write_vendor_ids(self.request.user):
            raise PermissionDenied("Ce livreur n'est pas géré par vous.")
        quartier = serializer.validated_data["quartier"].strip()
        if not quartier:
            raise ValidationError({"quartier": "Quartier requis."})
        # Upsert on (vendor, quartier).
        VendorQuartierDefault.objects.update_or_create(
            vendor_id=driver.vendor_id, quartier=quartier, defaults={"driver": driver},
        )
        serializer.instance = VendorQuartierDefault.objects.get(
            vendor_id=driver.vendor_id, quartier=quartier
        )

    def perform_destroy(self, instance):
        if instance.vendor_id not in _write_vendor_ids(self.request.user):
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied("Non autorisé.")
        instance.delete()


class DeliveryViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = DeliverySerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        try:
            delivery_svc.backfill_deliveries()
        except Exception:  # noqa: BLE001
            logger.exception("backfill_deliveries failed")

        qs = (
            Delivery.objects.select_related("driver", "vendor", "order")
            .prefetch_related("order__items__product")
            .filter(vendor_id__in=_read_vendor_ids(self.request.user))
        )
        p = self.request.query_params
        s = p.get("status")
        if s == "open":
            qs = qs.exclude(status__in=[DeliveryStatus.DELIVERED, DeliveryStatus.FAILED,
                                        DeliveryStatus.CANCELLED])
        elif s:
            qs = qs.filter(status=s)
        if p.get("driver"):
            qs = qs.filter(driver_id=p["driver"])
        if p.get("vendor"):
            qs = qs.filter(vendor_id=p["vendor"])
        if p.get("quartier"):
            qs = qs.filter(quartier__iexact=p["quartier"])
        search = (p.get("search") or "").strip()
        if search:
            qs = qs.filter(
                Q(order__order_number__icontains=search)
                | Q(order__customer_name__icontains=search)
                | Q(order__customer_phone__icontains=search)
            )
        return qs.order_by("quartier", "status", "-created_at")

    def _may_act(self, delivery):
        return (
            self.request.user.is_staff
            or has_vendor_access(self.request.user, delivery.vendor, VendorPermission.ORDERS)
        )

    @action(detail=True, methods=["post"])
    def cod(self, request, pk=None):
        """Override the delivery-fee amount the courier collects at the door
        (defaults to the vendor's zone fee, split across vendors on the order)."""
        from decimal import Decimal, InvalidOperation

        d = self.get_object()
        if not self._may_act(d):
            return Response({"detail": "Non autorisé."}, status=http.HTTP_403_FORBIDDEN)
        try:
            amount = Decimal(str(request.data.get("cod_amount")))
        except (InvalidOperation, TypeError):
            return Response({"detail": "Montant invalide."}, status=http.HTTP_400_BAD_REQUEST)
        if amount < 0:
            return Response({"detail": "Le montant ne peut pas être négatif."},
                            status=http.HTTP_400_BAD_REQUEST)
        d.cod_amount = amount
        d.save(update_fields=["cod_amount", "updated_at"])
        return Response(DeliverySerializer(d, context={"request": request}).data)

    @action(detail=True, methods=["post"])
    def assign(self, request, pk=None):
        d = self.get_object()
        if not self._may_act(d):
            return Response({"detail": "Non autorisé."}, status=http.HTTP_403_FORBIDDEN)
        driver = Driver.objects.filter(
            pk=request.data.get("driver_id"), vendor_id=d.vendor_id, is_active=True
        ).first()
        if not driver:
            return Response({"detail": "Livreur introuvable pour cette boutique."},
                            status=http.HTTP_400_BAD_REQUEST)
        try:
            d = delivery_svc.assign_driver(d, driver)
        except delivery_svc.DeliveryError as e:
            return Response({"detail": str(e)}, status=http.HTTP_400_BAD_REQUEST)
        _notify(whatsapp_service.notify_driver_assigned, d)
        _notify(whatsapp_service.notify_delivery_assigned, d)
        return Response(DeliverySerializer(d, context={"request": request}).data)

    @action(detail=True, methods=["post"])
    def status(self, request, pk=None):
        d = self.get_object()
        if not self._may_act(d):
            return Response({"detail": "Non autorisé."}, status=http.HTTP_403_FORBIDDEN)
        new_status = request.data.get("status")
        if new_status not in DeliveryStatus.values:
            return Response({"detail": "Statut invalide."}, status=http.HTTP_400_BAD_REQUEST)
        cod = request.data.get("cod_collected")
        try:
            d = delivery_svc.set_status(
                d, new_status,
                recipient_name=request.data.get("recipient_name", ""),
                delivery_note=request.data.get("delivery_note", ""),
                failure_reason=request.data.get("failure_reason", ""),
                proof_photo=request.FILES.get("proof_photo"),
                cod_collected=(None if cod is None else cod in (True, "true", "1", "on")),
            )
        except delivery_svc.DeliveryError as e:
            return Response({"detail": str(e)}, status=http.HTTP_400_BAD_REQUEST)
        if d.status == DeliveryStatus.DELIVERED:
            _notify(whatsapp_service.notify_delivery_completed, d)
        return Response(DeliverySerializer(d, context={"request": request}).data)

    @action(detail=False, methods=["post"])
    def remit(self, request):
        """La boutique note l'argent des livraisons que le livreur lui a remis
        (remitted=false annule la note)."""
        ids = request.data.get("delivery_ids")
        if not isinstance(ids, list) or not ids:
            raise ValidationError({"delivery_ids": "Choisissez au moins une livraison."})
        try:
            rows = list(Delivery.objects.filter(pk__in=ids, status=DeliveryStatus.DELIVERED).select_related("vendor"))
        except (ValueError, DjangoValidationError):
            raise ValidationError({"delivery_ids": "Identifiants invalides."})
        for d in rows:
            _require_expenses(request.user, d.vendor)
        qs = Delivery.objects.filter(pk__in=[d.pk for d in rows])
        if request.data.get("remitted", True) in (False, "false", "0", 0):
            updated = qs.update(cod_remitted_at=None, cod_remitted_by=None)
        else:
            updated = qs.filter(cod_remitted_at__isnull=True).update(
                cod_remitted_at=timezone.now(), cod_remitted_by=request.user,
            )
        return Response({"updated": updated})

    @action(detail=False, methods=["post"], url_path="bulk-assign")
    def bulk_assign(self, request):
        driver = Driver.objects.filter(pk=request.data.get("driver_id"), is_active=True).first()
        if not driver:
            return Response({"detail": "Livreur introuvable."}, status=http.HTTP_400_BAD_REQUEST)
        ids = request.data.get("delivery_ids") or []
        qs = Delivery.objects.filter(pk__in=ids, vendor_id=driver.vendor_id)
        done = 0
        for d in qs:
            if not self._may_act(d):
                continue
            try:
                d = delivery_svc.assign_driver(d, driver)
                done += 1
            except delivery_svc.DeliveryError:
                continue
            _notify(whatsapp_service.notify_driver_assigned, d)
            _notify(whatsapp_service.notify_delivery_assigned, d)
        return Response({"assigned": done})


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def driver_stats(request):
    """Per-livreur workload: active load now + throughput / quality over 30 days."""
    vendor_ids = _read_vendor_ids(request.user)
    v = request.query_params.get("vendor")
    drivers = Driver.objects.filter(vendor_id__in=vendor_ids)
    if v:
        drivers = drivers.filter(vendor_id=v)

    now = timezone.now()
    d1 = now - timedelta(days=1)
    d7 = now - timedelta(days=7)
    d30 = now - timedelta(days=30)

    rows = []
    for drv in drivers.select_related("vendor"):
        dd = Delivery.objects.filter(driver=drv)
        delivered30 = dd.filter(status=DeliveryStatus.DELIVERED, delivered_at__gte=d30)
        failed30 = dd.filter(status=DeliveryStatus.FAILED, failed_at__gte=d30)
        n_del30 = delivered30.count()
        n_fail30 = failed30.count()
        durations = [
            (row.delivered_at - row.assigned_at).total_seconds()
            for row in delivered30.filter(assigned_at__isnull=False).only("delivered_at", "assigned_at")
        ]
        avg_secs = sum(durations) / len(durations) if durations else None
        rows.append({
            "driver_id": str(drv.id),
            "name": drv.name,
            "vehicle_type": drv.vehicle_type,
            "vehicle_type_display": drv.get_vehicle_type_display(),
            "vendor_name": drv.vendor.name,
            "is_active": drv.is_active,
            "active_load": dd.exclude(status__in=[DeliveryStatus.DELIVERED, DeliveryStatus.FAILED,
                                                  DeliveryStatus.CANCELLED]).count(),
            "delivered_today": dd.filter(status=DeliveryStatus.DELIVERED, delivered_at__gte=d1).count(),
            "delivered_7d": dd.filter(status=DeliveryStatus.DELIVERED, delivered_at__gte=d7).count(),
            "delivered_30d": n_del30,
            "failed_7d": dd.filter(status=DeliveryStatus.FAILED, failed_at__gte=d7).count(),
            "success_rate": (
                round(100 * n_del30 / (n_del30 + n_fail30)) if (n_del30 + n_fail30) else None
            ),
            "avg_hours_to_deliver": round(avg_secs / 3600, 1) if avg_secs else None,
            "cod_collected_7d": str(
                dd.filter(status=DeliveryStatus.DELIVERED, delivered_at__gte=d7, cod_collected=True)
                .aggregate(s=Sum("cod_amount"))["s"] or 0
            ),
        })
    rows.sort(key=lambda r: (-r["active_load"], -r["delivered_7d"]))
    return Response({"drivers": rows})


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def delivery_accounts(request):
    """Comptes des livraisons d'une boutique sur la période."""
    try:
        vendor = Vendor.objects.filter(pk=request.query_params.get("vendor")).first()
    except (ValueError, DjangoValidationError):
        vendor = None
    if vendor is None:
        return Response({"detail": "Boutique introuvable."}, status=http.HTTP_404_NOT_FOUND)
    _require_expenses(request.user, vendor)
    start, end = _period(request.query_params)
    return Response(driver_accounts.as_json(driver_accounts.accounts(vendor, start, end)))


def _notify(fn, arg):
    try:
        fn(arg)
    except Exception:  # noqa: BLE001
        logger.exception("delivery notification failed: %s", getattr(fn, "__name__", fn))
