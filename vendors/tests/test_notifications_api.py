"""Notifications de l'espace : création, envoi aux appareils des membres actifs, API de la cloche et des abonnements."""
from datetime import timedelta
from unittest import mock

from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APITestCase

from catalog.tests.factories import make_user, make_vendor, make_vendor_owner
from vendors import notifications
from vendors.models import (
    PushSubscription, VendorNotification, VendorNotificationKind, VendorStaff, VendorStaffRole,
)
from vendors.plans import SubscriptionStatus

P256DH = "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4"
AUTH = "BTBZMqHH6r4Tts7J_aSIgg"


def subscribe(user, n=1):
    return PushSubscription.objects.create(
        user=user, endpoint=f"https://fcm.googleapis.com/fcm/send/{user.pk}-{n}", p256dh=P256DH, auth=AUTH,
    )


@mock.patch.object(notifications, "_in_background", lambda fn, *args: fn(*args))
class NotifyTests(APITestCase):
    def setUp(self):
        self.vendor = make_vendor()
        self.owner = make_vendor_owner(self.vendor)
        self.employee = make_user()
        VendorStaff.objects.create(vendor=self.vendor, user=self.employee, role=VendorStaffRole.STAFF)
        self.suspended = make_user()
        VendorStaff.objects.create(vendor=self.vendor, user=self.suspended, role=VendorStaffRole.STAFF,
                                   suspended_at=timezone.now())
        self.stranger = make_vendor_owner(make_vendor())

    def notify(self, **kwargs):
        # Envoi simulé jusqu'après l'exécution des rappels de fin de transaction.
        with mock.patch.object(notifications.webpush, "send", return_value="sent") as send, \
                self.captureOnCommitCallbacks(execute=True):
            result = notifications.notify(
                self.vendor, VendorNotificationKind.ORDER_NEW, "Nouvelle commande #ZY1",
                "Awa · 2 articles · 10 000 FCFA", "/vendeur/commandes", **kwargs,
            )
        return result, send

    def test_notify_envoie_aux_seuls_membres_actifs(self):
        mine = [subscribe(self.owner), subscribe(self.owner, 2), subscribe(self.employee)]
        subscribe(self.suspended)
        subscribe(self.stranger)
        notification, send = self.notify(urgency="high")
        self.assertEqual(notification.vendor, self.vendor)
        self.assertEqual({c.args[0].endpoint for c in send.call_args_list}, {s.endpoint for s in mine})
        payload = send.call_args_list[0].args[1]
        self.assertEqual(payload["title"], "Nouvelle commande #ZY1")
        self.assertEqual(payload["url"], "/vendeur/commandes")
        self.assertEqual(payload["unread"], 1)
        self.assertEqual(send.call_args_list[0].kwargs["urgency"], "high")

    def test_notify_dedup_key(self):
        first, _ = self.notify(dedup_key="order-new:1:1")
        again, send = self.notify(dedup_key="order-new:1:1")
        self.assertIsNotNone(first)
        self.assertIsNone(again)
        send.assert_not_called()
        self.assertEqual(VendorNotification.objects.count(), 1)

    def test_abonnement_disparu_supprime(self):
        subscribe(self.owner)
        with mock.patch.object(notifications.webpush, "send", return_value="gone"), \
                self.captureOnCommitCallbacks(execute=True):
            notifications.notify(self.vendor, VendorNotificationKind.LOW_STOCK, "Stock bas", "", "/vendeur/inventaire")
        self.assertFalse(PushSubscription.objects.exists())

    def test_boutique_verrouillee_pas_de_push(self):
        subscribe(self.owner)
        self.vendor.subscription_status = SubscriptionStatus.PAST_DUE
        self.vendor.save(update_fields=["subscription_status"])
        notification, send = self.notify()
        self.assertIsNotNone(notification)
        send.assert_not_called()

    def test_erreur_jamais_propagee(self):
        with mock.patch.object(VendorNotification.objects, "create", side_effect=RuntimeError("panne")), \
                self.assertLogs("vendors.notifications", level="ERROR"):
            self.assertIsNone(notifications.notify(self.vendor, VendorNotificationKind.LOW_STOCK, "x", "", "/vendeur"))


class BellApiTests(APITestCase):
    def setUp(self):
        self.vendor = make_vendor()
        self.owner = make_vendor_owner(self.vendor)
        for i in range(3):
            VendorNotification.objects.create(vendor=self.vendor, kind=VendorNotificationKind.ORDER_NEW,
                                              title=f"Commande {i}", body="", url="/vendeur/commandes")
        self.client.force_authenticate(self.owner)

    def test_liste_et_non_lues(self):
        r = self.client.get(f"/api/vendors/notifications/?vendor={self.vendor.id}")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json()["unread"], 3)
        self.assertEqual([i["title"] for i in r.json()["items"]], ["Commande 2", "Commande 1", "Commande 0"])
        self.assertTrue(all(i["unread"] for i in r.json()["items"]))

    def test_vu_remet_a_zero(self):
        r = self.client.post("/api/vendors/notifications/seen/", {"vendor": self.vendor.id}, format="json")
        self.assertEqual(r.json(), {"unread": 0})
        r = self.client.get(f"/api/vendors/notifications/?vendor={self.vendor.id}")
        self.assertEqual(r.json()["unread"], 0)
        self.assertFalse(any(i["unread"] for i in r.json()["items"]))

    def test_nouveau_membre_ne_voit_pas_l_ancien_comme_non_lu(self):
        VendorNotification.objects.update(created_at=timezone.now() - timedelta(days=2))
        newcomer = make_user()
        VendorStaff.objects.create(vendor=self.vendor, user=newcomer, role=VendorStaffRole.STAFF)
        self.client.force_authenticate(newcomer)
        r = self.client.get(f"/api/vendors/notifications/?vendor={self.vendor.id}")
        self.assertEqual(r.json()["unread"], 0)
        self.assertEqual(len(r.json()["items"]), 3)

    def test_autre_boutique_et_suspendu_refuses(self):
        self.client.force_authenticate(make_vendor_owner(make_vendor()))
        self.assertEqual(self.client.get(f"/api/vendors/notifications/?vendor={self.vendor.id}").status_code, 403)
        suspended = make_user()
        VendorStaff.objects.create(vendor=self.vendor, user=suspended, role=VendorStaffRole.STAFF,
                                   suspended_at=timezone.now())
        self.client.force_authenticate(suspended)
        self.assertEqual(self.client.get(f"/api/vendors/notifications/?vendor={self.vendor.id}").status_code, 403)
        r = self.client.post("/api/vendors/notifications/seen/", {"vendor": self.vendor.id}, format="json")
        self.assertEqual(r.status_code, 403)


class PushApiTests(APITestCase):
    def setUp(self):
        self.user = make_vendor_owner(make_vendor())
        self.client.force_authenticate(self.user)
        self.body = {"endpoint": "https://fcm.googleapis.com/fcm/send/abc", "keys": {"p256dh": P256DH, "auth": AUTH}}

    @override_settings(VAPID_PUBLIC_KEY="CLE")
    def test_cle_publique(self):
        self.assertEqual(self.client.get("/api/vendors/push/key/").json(), {"public_key": "CLE"})

    @override_settings(VAPID_PUBLIC_KEY="")
    def test_cle_publique_absente(self):
        self.assertEqual(self.client.get("/api/vendors/push/key/").json(), {"public_key": None})

    def test_abonnement_puis_reprise_par_un_autre_compte(self):
        self.assertEqual(self.client.post("/api/vendors/push/subscriptions/", self.body, format="json").status_code, 201)
        other = make_vendor_owner(make_vendor())
        self.client.force_authenticate(other)
        self.client.post("/api/vendors/push/subscriptions/", self.body, format="json")
        self.assertEqual(PushSubscription.objects.get().user, other)

    def test_service_push_inconnu_refuse(self):
        for endpoint in ("https://exemple.com/push", "http://fcm.googleapis.com/x", "https://10.0.0.1/x",
                         "https://fcm.googleapis.com.evil.sn/x"):
            body = {**self.body, "endpoint": endpoint}
            self.assertEqual(self.client.post("/api/vendors/push/subscriptions/", body, format="json").status_code, 400,
                             endpoint)
        bad_keys = {**self.body, "keys": {"p256dh": "court", "auth": AUTH}}
        self.assertEqual(self.client.post("/api/vendors/push/subscriptions/", bad_keys, format="json").status_code, 400)
        self.assertFalse(PushSubscription.objects.exists())

    def test_desabonnement(self):
        self.client.post("/api/vendors/push/subscriptions/", self.body, format="json")
        r = self.client.post("/api/vendors/push/subscriptions/delete/", {"endpoint": self.body["endpoint"]},
                             format="json")
        self.assertEqual(r.status_code, 204)
        self.assertFalse(PushSubscription.objects.exists())
