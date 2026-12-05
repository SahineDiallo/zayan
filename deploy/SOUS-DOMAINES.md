# Sous-domaines des boutiques — mise en production

Chaque boutique publique a son propre site à `https://{slug}.zayan-sn.com`, avec sa barre de navigation, son pied de
page et quatre pages : accueil (le modèle choisi par le marchand, puis ses produits), boutique (tout le catalogue, avec
filtres), à propos et contact. Chaque page est rendue par le serveur et indexable : titre, description, image d'aperçu,
adresse canonique, fiche `Store` (JSON-LD) sur l'accueil, `robots.txt` et `sitemap.xml` propres au sous-domaine. Les
fiches produit, le panier, la commande et la connexion restent pour l'instant sur `zayan-sn.com`.

```
awa.zayan-sn.com/                    → accueil du site de la boutique « awa »
awa.zayan-sn.com/boutique            → son catalogue (aussi /a-propos, /contact)
awa.zayan-sn.com/autre               → page introuvable de la boutique (404)
zayan-sn.com/boutiques/awa/contact   → awa.zayan-sn.com/contact (308, permanente)
```

Tout dépend d'une variable du frontend, **`NEXT_PUBLIC_SHOP_ROOT_DOMAIN`**. Vide (la situation par défaut), le site de
chaque boutique est servi à `/boutiques/{slug}` (`/boutiques/awa/contact`…). On peut donc déployer le code avant que
l'infrastructure soit prête.

## Ordre des étapes

L'ordre compte. Si la variable est renseignée avant que le DNS et le certificat fonctionnent, `/boutiques/awa`
redirige vers une adresse qui ne répond pas.

### 1. Déployer le code, variable vide

Le code apporte déjà, sans sous-domaine :
- le site de chaque boutique à `/boutiques/{slug}`, rendu par le serveur, avec ses métadonnées ;
- `robots.txt`, qui exclut les espaces privés (`/vendeur`, `/gestion`, `/compte`, `/panier`, `/commande`,
  `/connexion`).

Pas de migration.

### 2. Corriger les slugs existants

Chaque boutique doit avoir son sous-domaine. Le slug sert de nom d'hôte : pas de tiret bas, pas de nom réservé
(`marchands`, `www`…). Les nouvelles boutiques reçoivent toujours un slug valide ; celles créées avant peuvent avoir un
slug invalide.

```bash
python manage.py verifier_sous_domaines             # liste, sans rien modifier
python manage.py verifier_sous_domaines --corriger  # donne à chacune un slug valide et libre
```

La première commande liste les boutiques concernées et le slug proposé. La seconde l'applique et affiche, pour chaque
boutique, l'ancien et le nouveau slug.

**Changer un slug change l'adresse de la boutique** : les liens déjà partagés vers l'ancienne adresse
(`zayan-sn.com/boutiques/awa_cosmetiques`) ne mènent plus à la boutique. Garder la liste affichée pour prévenir chaque
marchand de sa nouvelle adresse.

Une boutique oubliée ne casse rien : son site reste servi à `/boutiques/{slug}` sur `zayan-sn.com`.

### 3. DNS : enregistrement générique

Chez l'hébergeur DNS de `zayan-sn.com` :

```
*.zayan-sn.com.   A   95.111.251.144
```

Les enregistrements existants (`marchands`, `www`…) gardent la priorité : un nom exact l'emporte toujours sur `*`.

Vérification : `dig +short nimporte-quoi.zayan-sn.com` doit répondre `95.111.251.144`.

### 4. Certificat https pour `*.zayan-sn.com`

Let's Encrypt ne délivre un certificat générique qu'avec le défi **DNS-01** : certbot ajoute lui-même un
enregistrement TXT, il lui faut donc un accès à l'API de l'hébergeur DNS. Il existe un greffon par hébergeur. Exemple
avec Cloudflare :

```bash
apt install python3-certbot-dns-cloudflare
# /root/.secrets/cloudflare.ini (chmod 600) : dns_cloudflare_api_token = <jeton limité à la zone, droit DNS:Edit>
certbot certonly --dns-cloudflare --dns-cloudflare-credentials /root/.secrets/cloudflare.ini \
  -d zayan-sn.com -d '*.zayan-sn.com'
```

Le renouvellement se fait alors seul. Sans greffon pour l'hébergeur actuel, le défi manuel (`--manual`) oblige à
recommencer à la main tous les 90 jours : mieux vaut alors confier le DNS de la zone à un hébergeur qui a une API.

### 5. nginx

**a. Nouveau bloc pour les sous-domaines.** Seul le frontend est nécessaire : le site de la boutique appelle l'API à
`zayan-sn.com/api`.

```nginx
server {
    listen 443 ssl http2;
    server_name *.zayan-sn.com;

    ssl_certificate     /etc/letsencrypt/live/zayan-sn.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/zayan-sn.com/privkey.pem;

    location / {
        proxy_pass http://127.0.0.1:3001;
        # Indispensable : le frontend reconnaît la boutique à son nom d'hôte.
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Host $host;
        proxy_set_header X-Forwarded-Proto https;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }
}

server {
    listen 80;
    server_name *.zayan-sn.com;
    return 301 https://$host$request_uri;
}
```

`marchands.zayan-sn.com` garde son propre bloc : nginx préfère un nom exact à un nom générique.

**b. Bloc existant de `zayan-sn.com` : fichiers statiques de Next.** En production, `next.config.ts` charge les
fichiers du frontend depuis `https://zayan-sn.com` (`assetPrefix`), y compris pour les pages des sous-domaines. Le
navigateur refuse une police venue d'une autre origine sans en-tête CORS : sans ce bloc, les sites des boutiques
s'affichent avec une police de secours.

```nginx
location /_next/static/ {
    proxy_pass http://127.0.0.1:3001;
    add_header Access-Control-Allow-Origin "*" always;
}
```

Ces fichiers sont publics : ouvrir leur lecture à toute origine n'expose rien.

Puis : `nginx -t && systemctl reload nginx`.

### 6. Activer

Dans `.env.production` du frontend :

```
NEXT_PUBLIC_SHOP_ROOT_DOMAIN=zayan-sn.com
```

Puis reconstruire et redémarrer : `npm run build`, puis `pm2 restart all`. Les variables `NEXT_PUBLIC_` sont inscrites
dans le code à la compilation, un simple redémarrage ne suffit pas.

Rien à changer côté Django : l'autorisation CORS des sous-domaines (`CORS_ALLOWED_ORIGIN_REGEXES`) est dans le code.

### 7. Vérifier

Remplacer `awa` par le slug d'une vraie boutique :

```bash
curl -sI https://zayan-sn.com/boutiques/awa/contact | grep -i location   # → https://awa.zayan-sn.com/contact
curl -s  https://awa.zayan-sn.com/ | grep -o '<title>[^<]*'               # → nom de la boutique
curl -s  https://awa.zayan-sn.com/contact | grep -o '<link rel="canonical"[^>]*>'
curl -s  -o /dev/null -w '%{http_code}\n' https://awa.zayan-sn.com/nimporte-quoi   # → 404
curl -s  https://awa.zayan-sn.com/robots.txt
curl -s  https://awa.zayan-sn.com/sitemap.xml | grep -c '<loc>'          # → 4 (ses pages)
curl -s  https://zayan-sn.com/sitemap.xml | grep -c '<loc>'
```

Dans un navigateur, sur le site d'une boutique, la police doit être celle du site (Albert Sans). Une police par défaut
signale l'absence de l'en-tête CORS de l'étape 5b.

### 8. Google Search Console

1. Ajouter une propriété de type **« Domaine »** `zayan-sn.com`. La vérification se fait par un enregistrement TXT.
   Cette propriété couvre tous les sous-domaines.
2. Soumettre `https://zayan-sn.com/sitemap.xml`, qui liste les pages des boutiques à leur sous-domaine. Google
   n'accepte ces adresses d'un autre hôte que parce que la propriété couvre le domaine entier.

## Revenir en arrière

Vider `NEXT_PUBLIC_SHOP_ROOT_DOMAIN`, puis reconstruire et redémarrer : les liens reviennent à `/boutiques/{slug}`.

**Garder le DNS et le bloc nginx en place** : la redirection `/boutiques/awa → awa.zayan-sn.com` est permanente (308),
les navigateurs et Google la gardent en mémoire. Interrupteur coupé, un sous-domaine affiche le site principal, ce qui
reste mieux qu'une erreur.

## Limites connues

- **Pas encore de fiche produit, de panier ni de commande dans le site de la boutique.** Le panier est rangé dans le
  navigateur pour une seule adresse : un article ajouté sur `awa.zayan-sn.com` n'apparaîtrait pas dans le panier de
  `zayan-sn.com`. Les cartes produit du site d'une boutique affichent donc « Voir le produit », qui mène à la fiche sur
  `zayan-sn.com`, où l'on ajoute au panier et commande.
- **Les filtres de la page Boutique** ne modifient pas l'adresse : seule la catégorie de départ y figure
  (`/boutique?categories=soins-visage`, lien des catégories de l'accueil).
- **Le bandeau des cookies** de la marketplace (une simple information, sans choix à faire) n'est pas repris dans le
  site des boutiques. À ajouter si le mentor le juge nécessaire.
- **Les fiches produit** ne sont pas encore dans le plan du site : construites dans le navigateur avec le titre
  générique du site, elles gagneraient d'abord à être rendues par le serveur comme les pages des boutiques.
