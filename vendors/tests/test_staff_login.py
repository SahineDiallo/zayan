"""The invited-staff login round trip: owner invites a team member by phone
(VendorStaffViewSet.create already generates a one-time temporary password),
and that password must actually authenticate through the legacy phone+
password endpoint the new /connexion-employe frontend page calls."""
from unittest.mock import MagicMock, patch

from rest_framework.test import APITestCase

from catalog.tests.factories import make_vendor, make_vendor_owner
from vendors.models import VendorPlan, VendorStaff, VendorStaffRole


class StaffInviteLoginTests(APITestCase):
    def setUp(self):
        self.vendor = make_vendor()
        self.vendor.plan = VendorPlan.DALINCOR  # staff_seats: 3 (Jànq-bi 0, Lingeer 1)
        self.vendor.save(update_fields=["plan"])
        self.owner = make_vendor_owner(self.vendor)
        self.client.force_authenticate(self.owner)

    @patch("catalog.services.whatsapp.SendmakoService.send_text", return_value=True)
    def test_invite_returns_a_usable_temporary_password(self, mock_send):
        r = self.client.post("/api/vendors/staff/", {
            "vendor": str(self.vendor.id), "phone": "770001122", "first_name": "Awa", "last_name": "Ba",
        }, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        temp_password = r.data["temporary_password"]
        self.assertTrue(temp_password)

        self.client.logout()
        r2 = self.client.post("/api/accounts/login/", {"username": "770001122", "password": temp_password}, format="json")
        self.assertEqual(r2.status_code, 200, r2.content)

    @patch("catalog.services.whatsapp.SendmakoService.send_text", return_value=True)
    def test_invite_sends_credentials_by_whatsapp(self, mock_send):
        r = self.client.post("/api/vendors/staff/", {
            "vendor": str(self.vendor.id), "phone": "770009988",
        }, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertTrue(r.data["whatsapp_sent"])
        mock_send.assert_called_once()
        sent_phone, sent_text = mock_send.call_args.args
        self.assertEqual(sent_phone, "770009988")
        self.assertIn(self.vendor.name, sent_text)
        self.assertIn(r.data["temporary_password"], sent_text)
        self.assertIn("connexion-employe", sent_text)

    @patch("catalog.services.whatsapp.requests.post")
    def test_temporary_password_is_masked_in_the_whatsapp_log(self, post):
        """Le mot de passe part bien à l'employé, mais le journal des envois
        (lisible et cherchable dans l'admin) n'en garde qu'une version masquée,
        y compris dans la réponse de Sendmako quand elle renvoie le message."""
        import json as jsonlib

        from catalog.models import WhatsAppOutboundMessage
        from catalog.services.whatsapp import whatsapp_service

        def echo(url, json, **kwargs):
            body = {"success": True, "data": json}
            return MagicMock(status_code=200, text=jsonlib.dumps(body, ensure_ascii=False),
                             **{"json.return_value": body})

        post.side_effect = echo
        with patch.object(whatsapp_service, "api_key", "k"):
            r = self.client.post("/api/vendors/staff/", {
                "vendor": str(self.vendor.id), "phone": "770004455", "first_name": "Awa {Ba}",
            }, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        password = r.data["temporary_password"]
        self.assertIn(password, post.call_args.kwargs["json"]["text"])
        logged = WhatsAppOutboundMessage.objects.get(to__endswith="770004455")
        self.assertNotIn(password, logged.text)
        self.assertIn("Mot de passe temporaire", logged.text)
        self.assertNotIn(password, logged.response)
        self.assertIn("(masqué)", logged.response)

    @patch("catalog.services.whatsapp.SendmakoService.send_text", return_value=False)
    def test_invite_still_succeeds_if_whatsapp_send_fails(self, mock_send):
        r = self.client.post("/api/vendors/staff/", {
            "vendor": str(self.vendor.id), "phone": "770008877",
        }, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertFalse(r.data["whatsapp_sent"])
        self.assertTrue(r.data["temporary_password"])

    @patch("catalog.services.whatsapp.SendmakoService.send_text", return_value=True)
    def test_existing_account_is_told_it_was_added_without_new_password(self, mock_send):
        # Avant, un numéro déjà inscrit sur Zayan ne recevait aucun message.
        from django.contrib.auth import get_user_model
        User = get_user_model()
        User.objects.create(username="existing-staffer-2", phone="770007766")

        r = self.client.post("/api/vendors/staff/", {
            "vendor": str(self.vendor.id), "phone": "770007766",
        }, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertTrue(r.data["whatsapp_sent"])
        self.assertTrue(r.data["existing_account"])
        self.assertNotIn("temporary_password", r.data)
        mock_send.assert_called_once()
        text = mock_send.call_args.args[1]
        self.assertIn("connexion-employe", text)
        self.assertNotIn("Mot de passe temporaire", text)

    @patch("catalog.services.whatsapp.SendmakoService.send_text", return_value=True)
    def test_invited_staff_has_no_permissions_until_owner_grants_them(self, mock_send):
        r = self.client.post("/api/vendors/staff/", {
            "vendor": str(self.vendor.id), "phone": "770002233",
        }, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        temp_password = r.data["temporary_password"]

        self.client.logout()
        self.client.post("/api/accounts/login/", {"username": "770002233", "password": temp_password}, format="json")
        r2 = self.client.get("/api/vendors/mine/")
        self.assertEqual(r2.status_code, 200, r2.content)
        perms = r2.data[0]["my_permissions"]
        self.assertFalse(perms["is_owner"])
        self.assertFalse(perms["pos"])
        self.assertFalse(perms["products"])
        self.assertFalse(perms["orders"])

    @patch("catalog.services.whatsapp.SendmakoService.send_text", return_value=True)
    def test_staff_sees_only_granted_section_in_my_permissions(self, mock_send):
        r = self.client.post("/api/vendors/staff/", {
            "vendor": str(self.vendor.id), "phone": "770003344",
        }, format="json")
        staff_id = r.data["id"]
        temp_password = r.data["temporary_password"]

        # Owner grants POS access only — this is exactly the "cashier" case
        # the connexion-employe redirect logic (firstPermittedPath) is for.
        self.client.patch(f"/api/vendors/staff/{staff_id}/", {"can_use_pos": True}, format="json")

        self.client.logout()
        self.client.post("/api/accounts/login/", {"username": "770003344", "password": temp_password}, format="json")
        r2 = self.client.get("/api/vendors/mine/")
        perms = r2.data[0]["my_permissions"]
        self.assertTrue(perms["pos"])
        self.assertFalse(perms["products"])
        self.assertFalse(perms["orders"])
        self.assertFalse(perms["settings"])

    @patch("catalog.services.whatsapp.SendmakoService.send_text", return_value=True)
    def test_wrong_password_is_rejected(self, mock_send):
        self.client.post("/api/vendors/staff/", {
            "vendor": str(self.vendor.id), "phone": "770004455",
        }, format="json")
        self.client.logout()
        r = self.client.post("/api/accounts/login/", {"username": "770004455", "password": "wrong-password"}, format="json")
        self.assertEqual(r.status_code, 401, r.content)

    def test_existing_user_with_same_phone_is_reused_not_duplicated(self):
        from django.contrib.auth import get_user_model
        User = get_user_model()
        existing = User.objects.create(username="existing-staffer", phone="770005566")
        existing.set_password("already-set-password")
        existing.save()

        r = self.client.post("/api/vendors/staff/", {
            "vendor": str(self.vendor.id), "phone": "770005566",
        }, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertNotIn("temporary_password", r.data)  # no new password generated for an existing account
        self.assertEqual(VendorStaff.objects.filter(vendor=self.vendor, user=existing, role=VendorStaffRole.STAFF).count(), 1)

        self.client.logout()
        r2 = self.client.post("/api/accounts/login/", {"username": "770005566", "password": "already-set-password"}, format="json")
        self.assertEqual(r2.status_code, 200, r2.content)
