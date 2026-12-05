"""Sous-domaine public d'une boutique : {slug}.zayan-sn.com.

Le slug d'une boutique sert directement de nom d'hôte. Il doit donc :
- être un nom DNS valide : minuscules, chiffres et tirets, sans tiret au début
  ni à la fin (le tiret bas, accepté par un SlugField, est interdit) ;
- ne pas avoir deux tirets en 3e et 4e position, réservés aux noms
  internationalisés (« xn--… ») ;
- ne pas prendre le nom d'un service de Zayan (www, api, marchands…).

La même règle existe côté frontend (frontend/src/lib/shopUrl.ts) : une
boutique dont le slug ne la respecte pas garde son adresse /boutiques/{slug}.
Toute modification se fait aux deux endroits.
"""
import re

from django.utils.text import slugify

# Longueur du champ Vendor.slug (SlugField, 50 par défaut). Un nom DNS
# accepterait 63 caractères, la base en garde 50.
SLUG_MAX_LENGTH = 50

# Noms déjà utilisés ou à garder pour Zayan. « marchands » est le site
# vitrine des marchands, déjà en ligne sur marchands.zayan-sn.com.
RESERVED_SUBDOMAINS = frozenset({
    "www", "api", "app", "admin", "administrateur", "zayan", "marchands", "marchand", "marketplace",
    "boutique", "boutiques", "vendeur", "vendeurs", "gestion", "compte",
    "static", "media", "cdn", "assets", "images",
    "mail", "webmail", "smtp", "imap", "pop", "ftp", "ns1", "ns2", "autodiscover",
    "blog", "aide", "support", "contact", "status", "docs",
    "dev", "test", "staging", "demo", "localhost",
})

_SUBDOMAIN_RE = re.compile(r"^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$")

# Préfixe donné à une boutique dont le nom tombe sur un nom réservé
# (« Marchands » → « boutique-marchands »), et slug d'une boutique dont le nom
# ne contient ni lettre ni chiffre.
FALLBACK_PREFIX = "boutique"
FALLBACK_SLUG = "ma-boutique"


def is_valid_shop_subdomain(slug):
    """Vrai si `slug` peut servir de sous-domaine à une boutique."""
    return (
        bool(slug)
        and _SUBDOMAIN_RE.match(slug) is not None
        and slug[2:4] != "--"
        and slug not in RESERVED_SUBDOMAINS
    )


def subdomain_slug_base(name):
    """Slug valide en DNS tiré d'un nom de boutique, sans garantie d'unicité.

    slugify() garde les tirets bas : ils deviennent des tirets, puis les
    tirets répétés sont fusionnés."""
    slug = slugify(name).replace("_", "-")
    slug = re.sub(r"-{2,}", "-", slug).strip("-")[:SLUG_MAX_LENGTH].strip("-")
    if not slug:
        return FALLBACK_SLUG
    if not is_valid_shop_subdomain(slug):
        slug = f"{FALLBACK_PREFIX}-{slug}"[:SLUG_MAX_LENGTH].strip("-")
    return slug


def unique_shop_slug(name, exclude_pk=None):
    """Slug valide en DNS et libre : `glow-co`, sinon `glow-co-2`, `glow-co-3`…"""
    from .models import Vendor

    base = subdomain_slug_base(name)
    others = Vendor.objects.all()
    if exclude_pk is not None:
        others = others.exclude(pk=exclude_pk)

    candidate, n = base, 1
    while others.filter(slug=candidate).exists():
        n += 1
        suffix = f"-{n}"
        candidate = f"{base[:SLUG_MAX_LENGTH - len(suffix)].rstrip('-')}{suffix}"
    return candidate
