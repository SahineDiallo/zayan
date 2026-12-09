#!/usr/bin/env bash
# Met en production le dernier commit de main, tel qu'il est sur GitHub.
#
# À lancer depuis la racine du projet, sur la branche main à jour :
#   ZAYAN_DEPLOY_HOST=<alias-ssh> bash deploy/deploy-prod.sh
#
# <alias-ssh> est un alias de ~/.ssh/config (machine, compte avec sudo, clé) :
# l'adresse du serveur et le nom du compte restent hors du dépôt, qui est public.
#
# Rien n'est copié depuis ton dossier local : le serveur récupère lui-même le
# commit sur GitHub. Ce qui n'est pas commité et poussé n'est donc jamais
# déployé, et le serveur reste identique à un commit connu.
#
# 1. Vérifie que ton dossier est propre et que ton main est celui de GitHub.
# 2. Envoie deploy/remote-deploy.sh (version du commit) sur le serveur.
# 3. Le lance avec sudo (mot de passe demandé une fois) : sauvegarde de la
#    base, mise du code sur le commit, migrations, build, redémarrage.
#
# Le fichier .env du serveur n'est jamais modifié par ce script.
set -euo pipefail

HOST="${ZAYAN_DEPLOY_HOST:-}"
REMOTE_DIR="zayan-deploy"   # dans le dossier personnel du compte ssh

say() { printf '\n\033[1;35m==> %s\033[0m\n' "$*"; }
die() { printf '\n\033[1;31mARRÊT : %s\033[0m\n' "$*"; exit 1; }

[ -f manage.py ] && [ -d frontend ] || die "lance ce script depuis la racine du projet zayan"
[ -n "$HOST" ] || die "indique l'alias ssh du serveur : ZAYAN_DEPLOY_HOST=<alias> bash deploy/deploy-prod.sh"

say "Vérification du dépôt local"
git fetch -q origin main
CHANGED=$(git status --porcelain --untracked-files=no)
[ -z "$CHANGED" ] || die "des fichiers suivis sont modifiés et ne seraient pas déployés :
$CHANGED
Commite-les et fais-les fusionner dans main (ou mets-les de côté avec git stash), puis relance."
SHA=$(git rev-parse origin/main)
[ "$(git rev-parse HEAD)" = "$SHA" ] || die "ton dossier n'est pas sur le dernier main de GitHub.
Fais : git switch main && git pull --ff-only, vérifie, puis relance."
UNTRACKED=$(git ls-files --others --exclude-standard)
[ -z "$UNTRACKED" ] || printf '  Fichiers non suivis, qui ne seront PAS déployés :\n%s\n' "$(printf '%s\n' "$UNTRACKED" | sed 's/^/    /')"
echo "  Commit à déployer : $(git log -1 --format='%h  %s' "$SHA")"

say "Envoi du script serveur"
git show "$SHA:deploy/remote-deploy.sh" \
  | ssh "$HOST" "mkdir -p ~/$REMOTE_DIR && cat > ~/$REMOTE_DIR/remote-deploy.sh"

say "Installation sur le serveur (mot de passe sudo demandé une fois)"
ssh -t "$HOST" "sudo -H bash ~/$REMOTE_DIR/remote-deploy.sh $SHA"

say "Vérification en ligne"
for url in https://zayan-sn.com/api/plans/ https://zayan-sn.com/ https://app.zayan-sn.com/ https://zayden.zayan-sn.com/; do
  curl -sS -o /dev/null -w "  %{http_code}  $url\n" "$url" || echo "  ÉCHEC  $url"
done
curl -sS -o /dev/null -w "  %{http_code}  webhook Wave en GET (405 attendu)\n" https://zayan-sn.com/api/webhooks/wave/ || true

say "Terminé"
