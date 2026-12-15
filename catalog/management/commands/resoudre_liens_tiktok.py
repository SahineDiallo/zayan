"""Remplace les liens TikTok déjà enregistrés sans numéro de vidéo (liens
courts de l'application) par le lien complet, pour qu'ils s'affichent sur la
fiche produit. À lancer une fois après le déploiement ; sans danger à relancer."""
from django.core.management.base import BaseCommand

from catalog.models import ProductVideo
from catalog.services.tiktok import TikTokLinkError, normalize_tiktok_url


class Command(BaseCommand):
    help = "Remplace les liens TikTok courts des produits par le lien complet de la vidéo."

    def handle(self, *args, **options):
        fixed = failed = 0
        for video in ProductVideo.objects.exclude(tiktok_url__regex=r"/video/\d+").select_related("product"):
            try:
                url = normalize_tiktok_url(video.tiktok_url)
            except TikTokLinkError as e:
                failed += 1
                self.stdout.write(f"Non résolu : {video.tiktok_url} (produit « {video.product.name} ») — {e}")
                continue
            ProductVideo.objects.filter(pk=video.pk).update(tiktok_url=url)
            fixed += 1
        self.stdout.write(f"{fixed} lien(s) corrigé(s), {failed} non résolu(s).")
