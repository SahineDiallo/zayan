# Sous-domaines des boutiques — mise en production

Chaque boutique publique a sa vitrine à `https://{slug}.zayan-sn.com`, rendue par le serveur et indexable : titre,
description, image d'aperçu, adresse canonique, fiche `Store` (JSON-LD), `robots.txt` et `sitemap.xml` propres au
sous-domaine. Les fiches produit, le panier, la commande et la connexion restent sur `zayan-sn.com`.

```
awa.zayan-sn.com/            → vitrine de la boutique « awa »
awa.zayan-sn.com/panier      → zayan-sn.com/panier (307)
zayan-sn.com/boutiques/awa   → awa.zayan-sn.com/ (308, permanente)
```

Tout dépend d'une variable du frontend, **`NEXT_PUBLIC_SHOP_ROOT_DOMAIN`**. Vide (la situation par défaut), les
vitrines restent à `/boutiques/{slug}` comme aujourd'hui. On peut donc déployer le code avant que l'infrastructure soit
prête.

## Ordre des étapes

L'ordre compte. Si la variable est renseignée avant que le DNS et le certificat fonctionnent, `/boutiques/awa`
redirige vers une adresse qui ne répond pas.

### 1. Déployer le code, variable vide

Le code apporte déjà, sans sous-domaine :
- vitrines rendues par le serveur, avec leurs métadonnées ;
- `robots.txt`, qui exclut les espaces privés (`/vendeur`, `/gestion`, `/compte`, `/panier`, `/commande`,
  `/connexion`).

Pas de migration.

### 2. Vérifier les slugs existants

```bash
python manage.py verifier_sous_domaines
```

La commande liste, sans rien modifier, les boutiques dont le slug ne peut pas servir de sous-domaine (tiret bas, nom
réservé comme `marchands` ou `www`…) et propose un slug valide. Une boutique dans ce cas garde son adresse
`/boutiques/{slug}`, rien ne casse. Pour lui donner un sous-domaine, changer son slug dans l'administration. Attention :
cela change son adresse, et les liens déjà partagés vers l'ancien slug ne mènent plus nulle part.

Les nouvelles boutiques reçoivent toujours un slug valide.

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

**a. Nouveau bloc pour les sous-domaines.** Seul le frontend est nécessaire : la vitrine appelle l'API à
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
navigateur refuse une police venue d'une autre origine sans en-tête CORS : sans ce bloc, les vitrines s'affichent avec
une police de secours.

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
curl -sI https://zayan-sn.com/boutiques/awa | grep -i location   # → https://awa.zayan-sn.com/
curl -s  https://awa.zayan-sn.com/ | grep -o '<title>[^<]*'       # → nom de la boutique
curl -sI https://awa.zayan-sn.com/panier | grep -i location       # → https://zayan-sn.com/panier
curl -s  https://awa.zayan-sn.com/robots.txt
curl -s  https://zayan-sn.com/sitemap.xml | grep -c '<loc>'
```

Dans un navigateur, sur la vitrine, la police doit être celle du site (Albert Sans). Une police par défaut signale
l'absence de l'en-tête CORS de l'étape 5b.

### 8. Google Search Console

1. Ajouter une propriété de type **« Domaine »** `zayan-sn.com`. La vérification se fait par un enregistrement TXT.
   Cette propriété couvre tous les sous-domaines.
2. Soumettre `https://zayan-sn.com/sitemap.xml`, qui liste les vitrines à leur sous-domaine. Google n'accepte ces
   adresses d'un autre hôte que parce que la propriété couvre le domaine entier.

## Revenir en arrière

Vider `NEXT_PUBLIC_SHOP_ROOT_DOMAIN`, puis reconstruire et redémarrer : les liens reviennent à `/boutiques/{slug}`.

**Garder le DNS et le bloc nginx en place** : la redirection `/boutiques/awa → awa.zayan-sn.com` est permanente (308),
les navigateurs et Google la gardent en mémoire. Interrupteur coupé, un sous-domaine affiche l'accueil du site, ce
qui reste mieux qu'une erreur.

## Limites connues

- **Le panier est rangé dans le navigateur pour une seule adresse.** Sur la vitrine, « Ajouter au panier » devient
  donc « Voir le produit », qui mène à la fiche sur `zayan-sn.com`, où l'on ajoute au panier. Le badge du panier de
  l'en-tête reste vide sur un sous-domaine.
- **Le bandeau des cookies réapparaît** sur chaque sous-domaine : l'accord est rangé lui aussi par adresse.
- **Les liens de l'en-tête et du pied de page** passent par une redirection (307) vers `zayan-sn.com`.
- **Les fiches produit** ne sont pas encore dans le plan du site : construites dans le navigateur avec le titre
  générique du site, elles gagneraient d'abord à être rendues par le serveur comme les vitrines.
