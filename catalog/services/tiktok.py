"""Liens TikTok des produits.

La fiche produit intègre la vidéo grâce à son numéro, présent seulement dans
le lien complet (https://www.tiktok.com/@boutique/video/<numéro>). Or
l'application TikTok partage un lien court (vt.tiktok.com/…, vm.tiktok.com/…)
ou un texte qui contient le lien : ces vidéos n'apparaissaient jamais. On
enregistre donc toujours le lien complet, sans les paramètres de suivi."""
import re
from urllib.parse import urljoin, urlsplit

import requests


class TikTokLinkError(ValueError):
    """Lien inutilisable ; le message s'affiche tel quel au vendeur."""


_URL_RE = re.compile(r"(?:https?://)?(?:[a-z0-9-]+\.)*tiktok\.com/\S*", re.IGNORECASE)
_VIDEO_PATH_RE = re.compile(r"^/(@[^/]+)/video/(\d+)")
_SHORT_HOSTS = {"vm.tiktok.com", "vt.tiktok.com"}
_MAX_REDIRECTS = 3
_HOW_TO = "Dans TikTok, ouvrez la vidéo, touchez Partager puis Copier le lien, et collez-le ici."
_UNREACHABLE = f"Impossible d’ouvrir ce lien TikTok. {_HOW_TO}"


def _follow(url):
    """Une redirection du lien court ; TikTok répond 301 vers le lien complet."""
    try:
        response = requests.get(url, allow_redirects=False, timeout=5, headers={"User-Agent": "Mozilla/5.0"})
    except requests.RequestException as e:
        raise TikTokLinkError(_UNREACHABLE) from e
    location = response.headers.get("Location")
    if response.status_code not in (301, 302, 303, 307, 308) or not location:
        raise TikTokLinkError(_UNREACHABLE)
    return urljoin(url, location)


def normalize_tiktok_url(text):
    """Lien ou texte collé -> https://www.tiktok.com/@compte/video/<numéro>.
    Lève TikTokLinkError si ce n'est pas une vidéo TikTok."""
    match = _URL_RE.search(text or "")
    if not match:
        raise TikTokLinkError(f"Collez le lien d’une vidéo TikTok. {_HOW_TO}")
    url = match.group(0)
    for _ in range(_MAX_REDIRECTS + 1):
        parts = urlsplit(url if "://" in url else f"https://{url}")
        host = (parts.hostname or "").lower()
        if host != "tiktok.com" and not host.endswith(".tiktok.com"):
            raise TikTokLinkError("Ce lien ne mène pas à TikTok.")
        video = _VIDEO_PATH_RE.match(parts.path)
        if video:
            return f"https://www.tiktok.com/{video.group(1)}/video/{video.group(2)}"
        if host in _SHORT_HOSTS or parts.path.startswith("/t/"):
            url = _follow(parts.geturl())
            continue
        raise TikTokLinkError(f"Ce lien n’est pas celui d’une vidéo TikTok. {_HOW_TO}")
    raise TikTokLinkError(_UNREACHABLE)


def video_id(url):
    """Numéro de la vidéo dans un lien complet, sinon None."""
    match = re.search(r"/video/(\d+)", url or "")
    return match.group(1) if match else None
