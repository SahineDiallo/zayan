"""Phase 2: voice notes (French or Wolof) -> transcribed French text -> the
same handle_message pipeline text messages already use. Two pieces tested
here: llm_provider.transcribe_audio in isolation (mocked Gemini client, no
network) and whatsapp_views._process_voice_message's dispatch/fallback logic
(mocked decrypt_media + transcribe_audio + handle_message)."""
from unittest.mock import MagicMock, patch

from django.test import TestCase, override_settings

from catalog import whatsapp_views
from catalog.services import llm_provider
from .factories import make_vendor


@override_settings(GEMINI_API_KEY="test-key")
class TranscribeAudioTests(TestCase):
    @patch("google.genai.Client")
    def test_returns_stripped_text_on_success(self, mock_client_cls):
        mock_response = MagicMock(text="  je veux ajouter une vente  ")
        mock_client_cls.return_value.models.generate_content.return_value = mock_response

        result = llm_provider.transcribe_audio(b"fake-audio-bytes", "audio/ogg")
        self.assertEqual(result, "je veux ajouter une vente")

    @patch("google.genai.Client")
    def test_returns_none_on_empty_response(self, mock_client_cls):
        mock_client_cls.return_value.models.generate_content.return_value = MagicMock(text="")
        self.assertIsNone(llm_provider.transcribe_audio(b"x", "audio/ogg"))

    @patch("google.genai.Client")
    def test_returns_none_on_api_error(self, mock_client_cls):
        mock_client_cls.return_value.models.generate_content.side_effect = Exception("network error")
        self.assertIsNone(llm_provider.transcribe_audio(b"x", "audio/ogg"))

    @override_settings(GEMINI_API_KEY=None)
    def test_returns_none_without_api_key(self):
        self.assertIsNone(llm_provider.transcribe_audio(b"x", "audio/ogg"))


class ProcessVoiceMessageTests(TestCase):
    def setUp(self):
        self.vendor = make_vendor()
        self.vendor.whatsapp_number = "770000001"
        self.vendor.save()
        self.phone = "770000001"

    @patch("catalog.services.whatsapp.whatsapp_service.send_text", return_value=True)
    @patch("catalog.services.assistant.handle_message")
    @patch("catalog.services.llm_provider.transcribe_audio")
    @patch("catalog.whatsapp_views.whatsapp.decrypt_media")
    def test_transcribed_text_reaches_handle_message(self, mock_decrypt, mock_transcribe, mock_handle, _send):
        mock_decrypt.return_value = b"audio-bytes"
        mock_transcribe.return_value = "est ce que mon stock est faible"

        whatsapp_views._process_voice_message(self.vendor.id, self.phone, {"mimetype": "audio/ogg"})

        mock_handle.assert_called_once_with(self.vendor, self.phone, "est ce que mon stock est faible")

    @patch("catalog.services.assistant.handle_message")
    @patch("catalog.services.llm_provider.transcribe_audio")
    @patch("catalog.whatsapp_views.whatsapp.decrypt_media")
    def test_sends_loading_ack_before_processing(self, mock_decrypt, mock_transcribe, mock_handle):
        """The vendor gets an immediate "un instant" reply before decrypt/
        transcribe/tool-use even start, so a slow reply doesn't read as the
        assistant being broken or having silently dropped the message."""
        mock_decrypt.return_value = b"audio-bytes"
        mock_transcribe.return_value = "combien j'ai vendu"
        with patch("catalog.services.whatsapp.whatsapp_service.send_text") as mock_send:
            whatsapp_views._process_voice_message(self.vendor.id, self.phone, {"mimetype": "audio/ogg"})
        first_call_args = mock_send.call_args_list[0][0]
        self.assertEqual(first_call_args[0], self.phone)
        self.assertIn("instant", first_call_args[1].lower())

    @patch("catalog.services.assistant.handle_message")
    @patch("catalog.whatsapp_views.whatsapp.decrypt_media")
    def test_decrypt_failure_sends_fallback_without_calling_handle_message(self, mock_decrypt, mock_handle):
        mock_decrypt.return_value = None
        with patch("catalog.services.whatsapp.whatsapp_service.send_text") as mock_send:
            whatsapp_views._process_voice_message(self.vendor.id, self.phone, {"mimetype": "audio/ogg"})
        mock_handle.assert_not_called()
        # Loading ack + failure fallback = 2 sends, not 1.
        self.assertEqual(mock_send.call_count, 2)

    @patch("catalog.services.assistant.handle_message")
    @patch("catalog.services.llm_provider.transcribe_audio")
    @patch("catalog.whatsapp_views.whatsapp.decrypt_media")
    def test_transcription_failure_sends_fallback_without_calling_handle_message(
        self, mock_decrypt, mock_transcribe, mock_handle
    ):
        mock_decrypt.return_value = b"audio-bytes"
        mock_transcribe.return_value = None
        with patch("catalog.services.whatsapp.whatsapp_service.send_text") as mock_send:
            whatsapp_views._process_voice_message(self.vendor.id, self.phone, {"mimetype": "audio/ogg"})
        mock_handle.assert_not_called()
        self.assertEqual(mock_send.call_count, 2)
