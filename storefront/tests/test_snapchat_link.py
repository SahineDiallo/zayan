"""Lien Snapchat dans le pied de page de la boutique, comme TikTok."""
from django.test import SimpleTestCase

from storefront.sections import FooterSerializer


class SnapchatLinkTests(SimpleTestCase):
    def test_snapchat_link_is_accepted(self):
        s = FooterSerializer(data={"snapchat": "https://www.snapchat.com/add/zayden"})
        self.assertTrue(s.is_valid(), s.errors)
        self.assertEqual(s.validated_data["snapchat"], "https://www.snapchat.com/add/zayden")

    def test_other_site_is_refused_for_snapchat(self):
        s = FooterSerializer(data={"snapchat": "https://example.com/zayden"})
        self.assertFalse(s.is_valid())
        self.assertIn("snapchat", s.errors)

    def test_old_footer_without_snapchat_still_valid(self):
        s = FooterSerializer(data={"text": "", "instagram": "", "tiktok": "", "facebook": ""})
        self.assertTrue(s.is_valid(), s.errors)
        self.assertEqual(s.validated_data["snapchat"], "")
