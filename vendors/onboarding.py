"""Inscription et premiers pas des boutiques (spec D2 §3 et §4)."""

# Ce que vend la boutique (étape 2 de l'assistant), dans l'ordre d'affichage.
SELLS_KEYS = ("soins", "cheveux", "naturel", "maquillage", "mode", "parfums", "bijoux", "autre")

# Mot de chaque réponse dans le texte d'accueil ; « autre » n'en a pas.
SELLS_WORDS = {
    "soins": "soins",
    "cheveux": "produits capillaires",
    "naturel": "produits naturels",
    "maquillage": "maquillage",
    "mode": "mode",
    "parfums": "parfums",
    "bijoux": "bijoux",
}
