#!/usr/bin/env bash
# Déploie le dossier local vers le serveur de production, avec le compte
# « teammate » (clé SSH + sudo avec mot de passe).
#
# À lancer depuis la racine du projet :   bash deploy/deploy-teammate.sh
#
# 1. Envoie le code dans ~/deploy-staging du compte teammate (aucun droit
#    particulier nécessaire).
# 2. Ouvre UNE session SSH qui lance deploy/remote-deploy.sh avec sudo :
#    le mot de passe de teammate est demandé une seule fois. Ce script copie le
#    code à sa place, sauvegarde la base, migre, reconstruit et redémarre.
#
# Le fichier .env du serveur n'est jamais modifié par ce script.
set -euo pipefail

HOST="teammate@77.216.209.8"
KEY="$HOME/.ssh/zayan_teammate"
SSH_OPTS=(-i "$KEY" -o IdentitiesOnly=yes)
STAGE="deploy-staging"   # dans /home/teammate

say() { printf '\n\033[1;35m==> %s\033[0m\n' "$*"; }

[ -f manage.py ] && [ -d frontend ] || { echo "Lance ce script depuis la racine du projet zayan."; exit 1; }
[ -f "$KEY" ] || { echo "Clé SSH introuvable : $KEY"; exit 1; }

say "Préparation du dossier d'envoi sur le serveur"
ssh "${SSH_OPTS[@]}" "$HOST" "mkdir -p ~/$STAGE/backend ~/$STAGE/frontend"

say "Envoi du backend"
rsync -az --delete --stats -e "ssh ${SSH_OPTS[*]}" \
  --exclude='.git' --exclude='venv' --exclude='.venv' --exclude='frontend' \
  --exclude='deploy' --exclude='media' --exclude='staticfiles' --exclude='static/CACHE' \
  --exclude='__pycache__' --exclude='*.pyc' --exclude='.env' --exclude='.env.*' \
  --exclude='db.sqlite3' --exclude='.DS_Store' --exclude='.superpowers' \
  ./ "$HOST:$STAGE/backend/"

say "Envoi du frontend"
rsync -az --delete --stats -e "ssh ${SSH_OPTS[*]}" \
  --exclude='node_modules' --exclude='.next' --exclude='.env' --exclude='.env.*' \
  --exclude='.DS_Store' --exclude='tsconfig.tsbuildinfo' \
  ./frontend/ "$HOST:$STAGE/frontend/"

say "Envoi du script serveur"
rsync -az -e "ssh ${SSH_OPTS[*]}" deploy/remote-deploy.sh "$HOST:$STAGE/remote-deploy.sh"

say "Installation sur le serveur (mot de passe sudo de teammate demandé une fois)"
ssh -t "${SSH_OPTS[@]}" "$HOST" "sudo -H bash ~/$STAGE/remote-deploy.sh /home/teammate/$STAGE"

say "Vérification en ligne"
for url in https://zayan-sn.com/api/plans/ https://zayan-sn.com/ https://app.zayan-sn.com/ https://zayden.zayan-sn.com/; do
  curl -sS -o /dev/null -w "  %{http_code}  $url\n" "$url" || echo "  ÉCHEC  $url"
done
curl -sS -o /dev/null -w "  %{http_code}  webhook Wave en GET (405 attendu)\n" https://zayan-sn.com/api/webhooks/wave/ || true

say "Terminé"
