# Sous-domaines des boutiques — mise en production

Chaque boutique publique a son propre site à `https://{slug}.zayan-sn.com`, avec sa barre de navigation (et son
panier), son pied de page et ses pages : accueil (le modèle choisi par le marchand, puis ses produits), boutique (tout
le catalogue, avec filtres), à propos, contact, fiches de ses produits, panier, commande et suivi de commande. Les
pages publiques sont rendues par le serveur et indexables : titre, description, image d'aperçu, adresse canonique,
fiche `Store` (JSON-LD) sur l'accueil, fiche `Product` (prix, stock, photos) sur chaque fiche produit, `robots.txt` et
`sitemap.xml` (pages et fiches produit) propres au sous-domaine. La connexion se fait sur `zayan-sn.com`, puis sur
`app.zayan-sn.com` une fois l'espace des établissements activé, séparément : voir
[Espace des établissements](#espace-des-établissements-sur-appzayan-sncom).

```
awa.zayan-sn.com/                    → accueil du site de la boutique « awa »
awa.zayan-sn.com/boutique            → son catalogue (aussi /a-propos, /contact)
awa.zayan-sn.com/produits/savon-noir → fiche d'un produit de la boutique (404 pour un produit d'une autre boutique)
awa.zayan-sn.com/panier              → son panier, puis /commander et /commande/…
awa.zayan-sn.com/autre               → page introuvable de la boutique (404)
zayan-sn.com/boutiques/awa/contact   → awa.zayan-sn.com/contact (308, permanente)
```

**Adresse de référence d'un produit** : sa fiche dans le site de sa boutique (`awa.zayan-sn.com/produits/savon-noir`).
La même fiche reste accessible sur la marketplace (`zayan-sn.com/produits/savon-noir`), mais elle déclare celle de la
boutique comme adresse canonique : Google n'indexe que celle-là, et le plan du site ne liste qu'elle. Pour revenir à
la marketplace comme référence : `frontend/src/app/produits/[slug]/page.tsx`, `lib/shopSite.ts` et `app/sitemap.ts`.

Après un paiement Wave commencé dans le site d'une boutique, Wave ramène le client à
`zayan-sn.com/boutiques/awa/commande/succes?…`, qui le redirige vers `awa.zayan-sn.com/commande/succes?…` : le
serveur Django n'a pas besoin de connaître l'état des sous-domaines (`catalog/wave_views.py`).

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

Rien à changer côté Django : l'autorisation des sous-domaines (`CORS_ALLOWED_ORIGIN_REGEXES`, et
`CSRF_TRUSTED_ORIGINS` pour un client connecté qui commande depuis le site d'une boutique) est dans le code.

### 7. Vérifier

Remplacer `awa` par le slug d'une vraie boutique :

```bash
curl -sI https://zayan-sn.com/boutiques/awa/contact | grep -i location   # → https://awa.zayan-sn.com/contact
curl -s  https://awa.zayan-sn.com/ | grep -o '<title>[^<]*'               # → nom de la boutique
curl -s  https://awa.zayan-sn.com/contact | grep -o '<link rel="canonical"[^>]*>'
curl -s  -o /dev/null -w '%{http_code}\n' https://awa.zayan-sn.com/nimporte-quoi   # → 404
curl -s  https://awa.zayan-sn.com/robots.txt
curl -s  https://awa.zayan-sn.com/sitemap.xml | grep -c '<loc>'          # → 4 (ses pages) + ses produits publiés
curl -s  https://zayan-sn.com/sitemap.xml | grep -c '<loc>'
# Une fiche produit (remplacer savon-noir) : contenu dans le HTML, adresse de référence sur les deux sites.
curl -s  https://awa.zayan-sn.com/produits/savon-noir | grep -o '<h1[^>]*>[^<]*'
curl -s  https://zayan-sn.com/produits/savon-noir | grep -o '<link rel="canonical"[^>]*>'   # → https://awa.zayan-sn.com/produits/savon-noir
```

La fiche `Product` d'une fiche produit se contrôle avec le test des résultats enrichis de Google
(https://search.google.com/test/rich-results) : il doit trouver le produit, son prix en XOF et sa disponibilité.

Dans un navigateur, sur le site d'une boutique, la police doit être celle du site (Albert Sans). Une police par défaut
signale l'absence de l'en-tête CORS de l'étape 5b.

Puis, toujours dans le site d'une boutique : ajouter un produit au panier, commander et payer avec Wave. Après le
paiement, Wave doit ramener à `awa.zayan-sn.com/commande/succes`, et la commande apparaître dans l'espace du marchand.
Recommencer connecté à un compte client (connexion sur `zayan-sn.com`) : une erreur 403 à la commande signale un
problème d'origine (`CSRF_TRUSTED_ORIGINS`).

### 8. Google Search Console

1. Ajouter une propriété de type **« Domaine »** `zayan-sn.com`. La vérification se fait par un enregistrement TXT.
   Cette propriété couvre tous les sous-domaines.
2. Soumettre `https://zayan-sn.com/sitemap.xml`, qui liste les pages et les fiches produit des boutiques à leur
   sous-domaine. Google
   n'accepte ces adresses d'un autre hôte que parce que la propriété couvre le domaine entier.

## Revenir en arrière

Vider `NEXT_PUBLIC_SHOP_ROOT_DOMAIN`, puis reconstruire et redémarrer : les liens reviennent à `/boutiques/{slug}`.

**Garder le DNS et le bloc nginx en place** : la redirection `/boutiques/awa → awa.zayan-sn.com` est permanente (308),
les navigateurs et Google la gardent en mémoire. Interrupteur coupé, un sous-domaine affiche le site principal, ce qui
reste mieux qu'une erreur.

## Limites connues

- **Un panier par site.** Le panier est rangé dans le navigateur pour une seule adresse : celui de `awa.zayan-sn.com`
  ne contient que les produits de la boutique, celui de `zayan-sn.com` reste à part. Un client qui ajoute des articles
  sur les deux sites passe deux commandes.
- **Interrupteur coupé** (ou slug invalide), le site de la boutique est servi à `zayan-sn.com/boutiques/awa/…` et
  partage donc le panier de la marketplace, qui peut contenir des produits d'autres boutiques. Après un paiement Wave,
  le client revient alors sur la marketplace.
- **La connexion** se fait sur `zayan-sn.com` (ou `app.zayan-sn.com`) : un client connecté y est reconnu dans le site des
  boutiques, mais il n'y a pas de bouton de connexion dans le site d'une boutique (la commande se fait sans compte).
- **Les filtres de la page Boutique** ne modifient pas l'adresse : seule la catégorie de départ y figure
  (`/boutique?categories=soins-visage`, lien des catégories de l'accueil).
- **Le bandeau des cookies** de la marketplace (une simple information, sans choix à faire) n'est pas repris dans le
  site des boutiques. À ajouter si le mentor le juge nécessaire.
- **La marketplace elle-même** n'est pas rendue par le serveur : ses pages attendent la relecture du panier
  (`PersistGate`, voir `components/Providers.tsx`) et le serveur n'envoie qu'un écran de chargement. Seules ses
  métadonnées (titre, adresse canonique) sont dans le HTML. Le site des boutiques n'a pas ce problème.
- **Le plan du site** est mis en cache une heure : un nouveau produit y apparaît au plus tard une heure après sa
  publication. Il est limité à 50 000 adresses ; au-delà, le découper (`generateSitemaps` de Next).

## Espace des établissements sur `app.zayan-sn.com`

L'espace des marchands et de leurs employés (tableau de bord, caisse, commandes…) passe de `zayan-sn.com/vendeur` à
`app.zayan-sn.com`, sans le préfixe `/vendeur`. Ses pages d'entrée le suivent : connexion des propriétaires (Google),
connexion des employés (numéro et mot de passe) et création de la boutique. L'équipe Zayan garde `/gestion` sur
`zayan-sn.com`.

```
app.zayan-sn.com/                → tableau de bord
app.zayan-sn.com/caisse          → la caisse (toute page de l'espace, sans /vendeur)
app.zayan-sn.com/connexion       → connexion (aussi /connexion-employe et /devenir-vendeur)
zayan-sn.com/vendeur/caisse      → app.zayan-sn.com/caisse (307)
zayan-sn.com/connexion?next=…    → app.zayan-sn.com/connexion?next=… (307)
app.zayan-sn.com/vendeur/caisse  → app.zayan-sn.com/caisse (308)
```

- **Rien n'est indexé** : en-tête `X-Robots-Tag: noindex, nofollow` sur chaque page, `robots.txt` qui interdit tout,
  plan du site vide.
- **Redirections temporaires (307)** depuis `zayan-sn.com` : une redirection permanente serait gardée par les
  navigateurs et rendrait l'espace injoignable après un retour en arrière.
- **Après la connexion**, on revient à la page demandée (`/connexion?next=/vendeur/caisse`), seulement si c'est une
  page de Zayan (`safeNextPath`, `frontend/src/lib/shopUrl.ts`). Un employé n'y revient que s'il y a accès ; sinon il
  arrive sur la première section de son menu.

Interrupteur à part de celui des boutiques : **`NEXT_PUBLIC_APP_SUBDOMAIN_ENABLED=true`**, sans effet tant que
`NEXT_PUBLIC_SHOP_ROOT_DOMAIN` est vide.

### Prérequis

Les sous-domaines des boutiques fonctionnent (étapes 1 à 7 ci-dessus) : `app.zayan-sn.com` utilise le même DNS
générique, le même certificat et le même bloc nginx.

Rien à changer côté Django : CORS et CSRF acceptent déjà `https://*.zayan-sn.com`. La session reste celle de l'API,
sur `zayan-sn.com` ; le navigateur l'envoie aussi depuis `app.zayan-sn.com`, qui fait partie du même site.

### 1. Google : déclarer la nouvelle adresse

Dans la console Google Cloud, ouvrir le client OAuth du site (celui de `NEXT_PUBLIC_GOOGLE_CLIENT_ID`), puis
**Origines JavaScript autorisées** : ajouter `https://app.zayan-sn.com`. Garder `https://zayan-sn.com`.

Sans cette étape, le bouton Google de `app.zayan-sn.com/connexion` ne fonctionne pas : les propriétaires ne peuvent
plus se connecter. Google indique que la prise en compte peut prendre de quelques minutes à quelques heures : attendre
avant l'étape 2.

### 2. Activer

Dans `.env.production` du frontend :

```
NEXT_PUBLIC_APP_SUBDOMAIN_ENABLED=true
```

Puis `npm run build` et `pm2 restart all`.

### 3. Vérifier

```bash
curl -sI https://zayan-sn.com/vendeur/caisse | grep -i location     # → https://app.zayan-sn.com/caisse
curl -sI https://zayan-sn.com/connexion | grep -i location          # → https://app.zayan-sn.com/connexion
curl -sI https://app.zayan-sn.com/connexion | grep -i x-robots-tag  # → noindex, nofollow
curl -s  https://app.zayan-sn.com/robots.txt                         # → Disallow: /
```

Puis dans un navigateur :
1. Ouvrir `https://app.zayan-sn.com/caisse` sans être connecté, cliquer sur « Se connecter », se connecter avec
   Google : retour à la caisse.
2. Faire une modification sans conséquence dans l'espace (renommer une gamme, puis lui rendre son nom). Une erreur
   403 signale un problème d'origine (`CSRF_TRUSTED_ORIGINS`).
3. Se déconnecter : retour à l'accueil de `zayan-sn.com`.
4. Se connecter comme employé sur `app.zayan-sn.com/connexion-employe`.

Le message WhatsApp envoyé à un nouvel employé donne toujours `zayan-sn.com/connexion-employe` (`vendors/views.py`),
qui redirige vers `app.zayan-sn.com`.

### Revenir en arrière

Vider `NEXT_PUBLIC_APP_SUBDOMAIN_ENABLED`, puis reconstruire et redémarrer : l'espace et la connexion reviennent sur
`zayan-sn.com`. `app.zayan-sn.com` renvoie alors vers l'accueil de `zayan-sn.com`. L'origine Google peut rester
déclarée.

## Marketplace sur `marketplace.zayan-sn.com`

La racine `zayan-sn.com` devient la page de présentation de Zayan (pour les boutiques), et la marketplace passe sur
`marketplace.zayan-sn.com`. La racine ne garde que la présentation : toute autre page y redirige vers la même adresse
sur la marketplace.

```
zayan-sn.com/                          → page de présentation (aussi www.), indexée
zayan-sn.com/presentation              → zayan-sn.com/ (308)
zayan-sn.com/produits/x?page=2         → marketplace.zayan-sn.com/produits/x?page=2 (308, permanente)
zayan-sn.com/vendeur/caisse            → app.zayan-sn.com/caisse (307, comme avant)
zayan-sn.com/boutiques/awa             → awa.zayan-sn.com/ (308, comme avant)
marketplace.zayan-sn.com/…             → ce que servait zayan-sn.com/… avant
marketplace.zayan-sn.com/presentation  → zayan-sn.com/ (308)
```

- **Redirections permanentes (308)** vers la marketplace : Google y reporte le référencement des pages.
- **Plan du site et robots.txt par adresse** : celui de la racine ne liste que `/` ; celui de la marketplace reprend
  la liste d'avant, sur ses adresses.
- **« Vendre sur Zayan »** (en-tête et menu mobile de la marketplace) mène à la présentation.

Interrupteur : **`NEXT_PUBLIC_MARKETPLACE_SUBDOMAIN_ENABLED=true`**, sans effet tant que
`NEXT_PUBLIC_SHOP_ROOT_DOMAIN` est vide.

### Prérequis

Le DNS générique, le certificat `*.zayan-sn.com` et le bloc nginx des sous-domaines (étapes 3 à 6 plus haut) :
`marketplace.zayan-sn.com` les utilise comme `app.`. Django accepte déjà `https://*.zayan-sn.com` (CORS, CSRF).

**Connexion Google** : si l'espace des établissements n'est pas encore sur `app.zayan-sn.com`
(`NEXT_PUBLIC_APP_SUBDOMAIN_ENABLED` vide), la page `/connexion` passe sur `marketplace.zayan-sn.com`. Déclarer
d'abord `https://marketplace.zayan-sn.com` dans les origines JavaScript autorisées du client Google (même démarche que
l'étape 1 de la section `app.zayan-sn.com`) ; sinon le bouton Google ne marche plus et les propriétaires ne peuvent plus
se connecter. Avec l'espace déjà sur `app.`, rien à faire.

### 1. Activer

Dans `.env.production` du frontend :

```
NEXT_PUBLIC_MARKETPLACE_SUBDOMAIN_ENABLED=true
```

Puis `npm run build` et `pm2 restart all`.

### 2. Django

Dans `.env` : `FRONTEND_URL=https://marketplace.zayan-sn.com`, puis redémarrer Django. Cette adresse sert aux retours
de paiement Wave, aux liens des messages WhatsApp et aux liens produit. Les liens vers `/vendeur/abonnement` passent
par la redirection vers `app.`. Si cette étape attend, les anciens liens marchent quand même : ils redirigent.

### 3. Vérifier

```bash
curl -sI https://zayan-sn.com/ | head -1                                # → 200
curl -sI https://zayan-sn.com/presentation | grep -i location           # → https://zayan-sn.com/
curl -sI https://zayan-sn.com/boutique | grep -i location               # → https://marketplace.zayan-sn.com/boutique
curl -sI https://marketplace.zayan-sn.com/boutique | head -1            # → 200
curl -s  https://zayan-sn.com/robots.txt                                # → Sitemap: https://zayan-sn.com/sitemap.xml
curl -s  https://zayan-sn.com/sitemap.xml                               # → une seule adresse : https://zayan-sn.com/
curl -s  https://marketplace.zayan-sn.com/robots.txt                    # → Sitemap: https://marketplace.zayan-sn.com/sitemap.xml
```

Puis dans un navigateur : la présentation s'affiche à `zayan-sn.com` sans l'en-tête de la marketplace ; « Marketplace »
y mène à `marketplace.zayan-sn.com` ; une commande payée avec Wave revient sur la marketplace ; la connexion Google
marche (sur `app.zayan-sn.com/connexion`, ou sur `marketplace.zayan-sn.com/connexion` si l'espace n'est pas sur `app.`).

### 4. Google Search Console

Soumettre `https://marketplace.zayan-sn.com/sitemap.xml` et suivre la couverture les semaines suivantes. L'outil
« changement d'adresse » ne s'applique pas : la racine garde un site.

### À savoir

Le panier et le choix sur les cookies sont gardés par le navigateur pour chaque adresse : les paniers en cours sur
`zayan-sn.com` sont perdus une fois, à la bascule, et la bannière des cookies réapparaît une fois.

### Revenir en arrière

Vider `NEXT_PUBLIC_MARKETPLACE_SUBDOMAIN_ENABLED`, reconstruire et redémarrer ; remettre `FRONTEND_URL`. La
marketplace revient à la racine. Les redirections permanentes gardées par les navigateurs mènent à
`marketplace.zayan-sn.com/x`, qui renvoie alors vers `zayan-sn.com/x` : aucun lien n'est cassé.

## Essayer en local

Chrome et Firefox envoient tout nom en `.localhost` vers la machine elle-même. Mais `app.localhost` et `localhost`
sont deux sites différents pour le navigateur : la session ouverte sur l'API (`localhost:8000`) ne serait pas envoyée depuis
`app.localhost:3000`. On prend donc une racine commune, `zayan.localhost`, comme en production avec `zayan-sn.com`.

`frontend/.env.local` :

```
NEXT_PUBLIC_API_URL=http://zayan.localhost:8000/api
NEXT_PUBLIC_URL=http://zayan.localhost:3000
NEXT_PUBLIC_SHOP_ROOT_DOMAIN=zayan.localhost:3000
NEXT_PUBLIC_APP_SUBDOMAIN_ENABLED=true
```

`.env` (Django) : `FRONTEND_URL=http://zayan.localhost:3000`. Django accepte déjà les noms en `.localhost` en
développement (`DEBUG`), et CORS les origines `http://….localhost:3000`.

Relancer `npm run dev` et `runserver` : leurs variables ne sont lues qu'au démarrage. Puis :
- site principal : http://zayan.localhost:3000 ;
- site d'une boutique : `http://{slug}.zayan.localhost:3000` ;
- espace des établissements : http://app.zayan.localhost:3000 ;
- avec `NEXT_PUBLIC_MARKETPLACE_SUBDOMAIN_ENABLED=true` : présentation sur http://zayan.localhost:3000, marketplace sur
  http://marketplace.zayan.localhost:3000.

La connexion Google n'est en général pas configurée en local. Pour se connecter, passer par l'administration Django
(http://zayan.localhost:8000/zayan-administrateur/), ou par la connexion des employés (numéro et mot de passe).
