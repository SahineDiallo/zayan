"""C2, tâche 5 : quota mensuel de l'assistant WhatsApp selon l'offre."""
from datetime import date, datetime, timedelta, timezone as dt_timezone
from unittest.mock import patch

from django.conf import settings
from django.utils import timezone
from rest_framework.test import APITestCase

from catalog import whatsapp_views
from catalog.tests.factories import make_vendor, make_vendor_owner
from vendors.models import AssistantUsage
from vendors.plans import FREE_PLAN, VendorPlan

HANDLE = "catalog.services.assistant.handle_message"
SEND = "catalog.services.whatsapp.whatsapp_service.send_text"
PHONE = "771234567"


class AssistantQuotaTests(APITestCase):
    def shop(self, plan=FREE_PLAN, used=0, capped=False, month=None):
        vendor = make_vendor(plan=plan)
        vendor.whatsapp_number = PHONE
        vendor.save()
        if used or capped:
            AssistantUsage.objects.create(
                vendor=vendor, month=month or timezone.localdate().replace(day=1), messages=used,
                capped_at=timezone.now() if capped else None,
            )
        return vendor

    def text(self, vendor):
        with patch(HANDLE) as handle, patch(SEND) as send:
            whatsapp_views._process_text_message(vendor.id, PHONE, "Combien de savons en stock ?")
        return handle, [c.args[1] for c in send.call_args_list]

    @staticmethod
    def count(vendor):
        return AssistantUsage.objects.get(vendor=vendor, month=timezone.localdate().replace(day=1)).messages

    def test_warning_at_80_percent_once(self):
        vendor = self.shop(used=38)
        _, sent = self.text(vendor)  # 39ᵉ
        self.assertFalse([m for m in sent if "Il vous reste" in m])
        handle, sent = self.text(vendor)  # 40ᵉ
        self.assertIn("Il vous reste 10 messages de l'assistant ce mois-ci.", sent)
        self.assertTrue(handle.called)
        _, sent = self.text(vendor)  # 41ᵉ
        self.assertFalse([m for m in sent if "Il vous reste" in m])

    def test_cap_answers_once_then_stays_silent(self):
        fixed = datetime(2026, 12, 5, 12, 0, tzinfo=dt_timezone.utc)
        vendor = self.shop(used=49, month=date(2026, 12, 1))
        with patch("django.utils.timezone.now", return_value=fixed):
            handle, _ = self.text(vendor)  # 50ᵉ, traité
            self.assertTrue(handle.called)
            handle, sent = self.text(vendor)  # 51ᵉ
            self.assertFalse(handle.called)
            self.assertEqual(sent, [
                "Vous avez utilisé vos 50 messages de l'assistant pour décembre. Ils reviennent le 1er janvier. "
                f"Pour continuer dès maintenant, passez à Lingeer : {settings.FRONTEND_URL.rstrip('/')}"
                "/vendeur/abonnement."
            ])
            handle, sent = self.text(vendor)  # 52ᵉ
            self.assertFalse(handle.called)
            self.assertEqual(sent, [])
        self.assertEqual(AssistantUsage.objects.get(vendor=vendor).messages, 50)

    @patch("catalog.services.llm_provider.transcribe_audio")
    @patch("catalog.whatsapp_views.whatsapp.decrypt_media")
    def test_voice_at_cap_is_not_transcribed(self, decrypt, transcribe):
        vendor = self.shop(used=50, capped=True)
        with patch(HANDLE) as handle, patch(SEND):
            whatsapp_views._process_voice_message(vendor.id, PHONE, {"mimetype": "audio/ogg"})
        self.assertFalse(decrypt.called)
        self.assertFalse(transcribe.called)
        self.assertFalse(handle.called)

    def test_new_month_starts_from_zero(self):
        last_month = (timezone.localdate().replace(day=1) - timedelta(days=1)).replace(day=1)
        vendor = self.shop(used=50, capped=True, month=last_month)
        handle, _ = self.text(vendor)
        self.assertTrue(handle.called)
        self.assertEqual(self.count(vendor), 1)

    def test_unlimited_plan_never_warns(self):
        vendor = self.shop(plan=VendorPlan.WURUS, used=4999)
        handle, sent = self.text(vendor)
        self.assertTrue(handle.called)
        self.assertFalse([m for m in sent if "Il vous reste" in m or "Vous avez utilisé" in m])
        self.assertEqual(self.count(vendor), 5000)

    def test_upgrade_at_cap_resumes(self):
        vendor = self.shop(used=50, capped=True)
        vendor.plan = VendorPlan.LINGUERE
        vendor.save()
        handle, _ = self.text(vendor)
        self.assertTrue(handle.called)
        self.assertEqual(self.count(vendor), 51)

    def test_plan_usage_shows_assistant_messages(self):
        vendor = self.shop(used=12)
        self.client.force_authenticate(make_vendor_owner(vendor))
        usage = self.client.get("/api/vendors/mine/").json()[0]["plan_usage"]
        self.assertEqual(usage["assistant_messages"], {"used": 12, "limit": 50})

    def test_waiting_message_failure_releases_quota(self):
        """Si WhatsApp refuse déjà le message d'attente, la réponse échouerait
        aussi : on ne lance pas le modèle et le message n'est pas compté."""
        vendor = self.shop(used=10)
        with patch(HANDLE) as handle, patch(SEND, return_value=False):
            whatsapp_views._process_text_message(vendor.id, PHONE, "Combien de savons en stock ?")
        self.assertFalse(handle.called)
        self.assertEqual(self.count(vendor), 10)

    @patch("catalog.whatsapp_views.whatsapp.decrypt_media")
    def test_voice_waiting_message_failure_releases_quota(self, decrypt):
        vendor = self.shop(used=10)
        with patch(HANDLE) as handle, patch(SEND, return_value=False):
            whatsapp_views._process_voice_message(vendor.id, PHONE, {"mimetype": "audio/ogg"})
        self.assertFalse(decrypt.called)
        self.assertFalse(handle.called)
        self.assertEqual(self.count(vendor), 10)
