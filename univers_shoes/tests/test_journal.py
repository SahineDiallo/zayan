"""Les erreurs du serveur doivent arriver dans le journal de uWSGI (sortie d'erreur).

Sans réglage LOGGING, Django n'écrit « Internal Server Error » que si DEBUG est
vrai, sinon il l'envoie par e-mail aux ADMINS (aucun n'est déclaré) : une panne
en production (clés Contabo absentes, par exemple) ne laissait aucune trace.
"""
import io
import logging

from django.test import SimpleTestCase, override_settings


@override_settings(DEBUG=False)
class JournalDesErreursTests(SimpleTestCase):
    def _sortie(self, logger_name, level, message):
        logger = logging.getLogger(logger_name)
        handlers = [h for h in logger.handlers if isinstance(h, logging.StreamHandler)]
        self.assertTrue(handlers, f"aucune sortie pour {logger_name}")
        stream = io.StringIO()
        old = [h.setStream(stream) for h in handlers]
        try:
            logger.log(level, message)
        finally:
            for handler, previous in zip(handlers, old):
                handler.setStream(previous)
        return stream.getvalue()

    def test_erreur_serveur_ecrite_dans_le_journal(self):
        sortie = self._sortie("django.request", logging.ERROR, "Internal Server Error: /api/storefront/images/")
        self.assertIn("Internal Server Error: /api/storefront/images/", sortie)

    def test_refus_ordinaires_hors_du_journal(self):
        # Les 4xx (session absente, adresse inconnue) sont normaux : pas de bruit.
        sortie = self._sortie("django.request", logging.WARNING, "Forbidden: /api/accounts/me/")
        self.assertEqual(sortie, "")
