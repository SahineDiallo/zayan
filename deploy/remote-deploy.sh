#!/usr/bin/env bash
# Partie serveur du déploiement, lancée en root par deploy-prod.sh :
#   sudo -H bash ~/zayan-deploy/remote-deploy.sh <commit>
#
# Le serveur héberge aussi LifeBeauty : ce script ne touche qu'à ZAYAN, dont
# tout appartient au compte zayan-user. Les dossiers ne sont pas devinés : ils
# sont lus dans la config uWSGI (backend) et dans PM2 (frontend), puis affichés
# et confirmés avant toute modification.
#
# Le code arrive par git : le clone du serveur récupère le commit sur GitHub
# et s'y place. Les fichiers ignorés ou absents du dépôt (.env, .venv, media,
# node_modules, .next...) ne sont jamais touchés.
set -Eeuo pipefail

SHA="${1:-}"
APP_USER=zayan-user
APP_HOME=$(getent passwd "$APP_USER" | cut -d: -f6)
UWSGI_UNIT=uwsgi-zayan
STAMP=$(date +%Y%m%d_%H%M%S)
KEEP_BACKUPS=5

say()  { printf '\n\033[1;35m==> %s\033[0m\n' "$*"; }
die()  { printf '\n\033[1;31mARRÊT : %s\033[0m\n' "$*"; exit 1; }
as_app() { sudo -iu "$APP_USER" bash -lc "source ~/.nvm/nvm.sh >/dev/null 2>&1 || true; $*"; }
# git du clone, en tant que zayan-user (sans shell de connexion : sortie propre).
git_app() { sudo -u "$APP_USER" -H git -c core.quotepath=off -C "$BE" "$@"; }

# Si une étape échoue, dire où en est le serveur.
OLD_HEAD=""; BACKUP=""
on_error() {
  printf '\n\033[1;31mLe déploiement s’est arrêté (ligne %s).\033[0m\n' "$1"
  [ -z "$OLD_HEAD" ] || echo "  Commit en production avant ce déploiement : $OLD_HEAD"
  [ -z "$BACKUP" ]   || echo "  Sauvegarde de la base faite avant : $BACKUP"
}
trap 'on_error $LINENO' ERR

[ "$(id -u)" -eq 0 ] || die "ce script doit tourner avec sudo"
cd /   # les commandes lancées en zayan-user ne doivent pas partir d'un dossier qu'il ne peut pas lire
[ -n "$APP_HOME" ] || die "compte $APP_USER introuvable"
[[ "$SHA" =~ ^[0-9a-f]{40}$ ]] || die "commit à déployer manquant ou invalide : « $SHA »"

# ------------------------------------------------------------ 0. détection
say "Recherche de l'installation ZAYAN"
systemctl cat "$UWSGI_UNIT" >/dev/null 2>&1 || die "service $UWSGI_UNIT introuvable"

# Backend : dossier « chdir » et environnement Python lus dans le .ini uWSGI.
INI=$(systemctl cat "$UWSGI_UNIT" | grep -oE '[^ =]+\.ini' | head -1 || true)
BE=""; VENV=""
if [ -n "$INI" ] && [ -f "$INI" ]; then
  BE=$(grep -E '^\s*chdir\s*=' "$INI" | head -1 | sed -E 's/^[^=]*=\s*//; s/\s+$//' || true)
  VENV=$(grep -E '^\s*(home|virtualenv|venv)\s*=' "$INI" | head -1 | sed -E 's/^[^=]*=\s*//; s/\s+$//' || true)
fi
if [ -z "$BE" ] || [ ! -f "$BE/manage.py" ]; then
  BE=$(find "$APP_HOME" -maxdepth 3 -name manage.py -not -path '*/node_modules/*' \
        -exec grep -l univers_shoes {} + 2>/dev/null | head -1 | xargs -r dirname || true)
fi
[ -n "$BE" ] && [ -f "$BE/manage.py" ] || die "backend ZAYAN introuvable (ni dans $INI, ni sous $APP_HOME)"
if [ -z "$VENV" ] || [ ! -x "$VENV/bin/python" ]; then
  VENV=""
  for v in "$BE/venv" "$BE/.venv" "$BE/env" "$APP_HOME/venv" "$APP_HOME/.venv"; do
    [ -x "$v/bin/python" ] && { VENV="$v"; break; }
  done
fi
[ -n "$VENV" ] || die "environnement Python du backend introuvable"

# Frontend : processus PM2 de zayan-user dont le dossier contient un package.json.
PM2_JSON=$(as_app "pm2 jlist" 2>/dev/null || echo '[]')
read -r PM2_NAME FE < <(printf '%s' "$PM2_JSON" | python3 -c '
import json, sys, os
raw = sys.stdin.read()
raw = raw[raw.find("["):] if "[" in raw else "[]"
try: procs = json.loads(raw)
except Exception: procs = []
best = None
for p in procs:
    env = p.get("pm2_env", {}); cwd = env.get("pm_cwd", ""); name = p.get("name", "")
    if os.path.isfile(os.path.join(cwd, "package.json")) and "life" not in name.lower():
        score = ("zayan" in name.lower()) * 2 + ("zayan" in cwd.lower())
        if best is None or score > best[0]: best = (score, name, cwd)
print(best[1], best[2]) if best else print("- -")
' || echo "- -")
[ "${PM2_NAME:--}" != "-" ] && [ -f "$FE/package.json" ] \
  || die "processus PM2 du frontend ZAYAN introuvable pour $APP_USER (lance « pm2 list » en tant que $APP_USER)"
# Le frontend vient du même clone git que le backend.
[ "$(realpath "$FE")" = "$(realpath "$BE/frontend")" ] \
  || die "le frontend ($FE) n'est pas $BE/frontend : ce script ne sait déployer que depuis un seul clone"

# Base : nom lu dans le .env du backend.
DB_NAME=$(grep -E '^\s*(DB_NAME|POSTGRES_DB)\s*=' "$BE/.env" 2>/dev/null | head -1 | sed -E 's/^[^=]*=\s*//; s/["'\'' ]//g' || true)
[ -n "$DB_NAME" ] || DB_NAME=zayan_db

# Code : le clone récupère GitHub ; le commit doit appartenir à main.
git_app rev-parse --is-inside-work-tree >/dev/null 2>&1 || die "$BE n'est pas un clone git"
git_app fetch -q origin
git_app merge-base --is-ancestor "$SHA" origin/main 2>/dev/null \
  || die "le commit $SHA n'est pas dans origin/main sur GitHub"
OLD_HEAD=$(git_app rev-parse HEAD)

# Ce qui, dans le clone, diffère du commit actuel : fichiers suivis modifiés et
# fichiers non suivis que le commit à déployer contient (copies d'anciens
# déploiements par rsync). Ils seront remplacés par la version de GitHub.
MODIFIED=$(git_app diff --name-only HEAD)
# Locale C : sort et comm doivent classer les noms de la même façon.
COLLIDING=$(LC_ALL=C comm -12 <(git_app ls-files --others --exclude-standard | LC_ALL=C sort) \
                              <(git_app ls-tree -r --name-only "$SHA" | LC_ALL=C sort))

echo "  uWSGI    : $UWSGI_UNIT ${INI:+($INI)}"
echo "  backend  : $BE"
echo "  python   : $VENV"
echo "  frontend : $FE (PM2 « $PM2_NAME », compte $APP_USER)"
echo "  base     : $DB_NAME (sauvegarde, on garde les $KEEP_BACKUPS plus récentes)"
echo "  code     : $(git_app log -1 --format='%h  %s' "$OLD_HEAD")"
echo "      vers : $(git_app log -1 --format='%h  %s' "$SHA")"
echo "             $(git_app rev-list --count "$OLD_HEAD..$SHA") commit(s) de plus"
if [ -n "$MODIFIED$COLLIDING" ]; then
  printf '\n  Le serveur ne correspond pas à son commit : %s fichier(s) modifié(s), %s fichier(s) non suivi(s)\n' \
    "$(printf '%s' "$MODIFIED" | grep -c . || true)" "$(printf '%s' "$COLLIDING" | grep -c . || true)"
  printf '  seront remplacés par la version de GitHub (copie de l’état actuel gardée dans %s) :\n' "$APP_HOME"
  printf '%s\n%s\n' "$MODIFIED" "$COLLIDING" | sed '/^$/d' | head -30 | sed 's/^/    /'
fi
read -r -p $'\nCes dossiers sont bien ceux de ZAYAN ? Continuer (o/N) ' ok
[ "$ok" = "o" ] || [ "$ok" = "O" ] || die "annulé, rien n'a été modifié"

# ------------------------------------------------------------ 1. sauvegarde
say "Sauvegarde de la base"
NEW_BACKUP="$APP_HOME/zayan_db_backup_${STAMP}.sql"
# Serveur partagé : la sauvegarde n'est lisible que par zayan-user, dès sa création.
(umask 077; sudo -u postgres pg_dump "$DB_NAME" > "$NEW_BACKUP") || die "sauvegarde impossible, rien n'a été modifié"
chown "$APP_USER": "$NEW_BACKUP"
BACKUP="$NEW_BACKUP"
ls -la "$BACKUP"
find "$APP_HOME" -maxdepth 1 -name 'zayan_db_backup_*.sql' -printf '%T@ %p\n' \
  | sort -rn | tail -n +$((KEEP_BACKUPS + 1)) | cut -d' ' -f2- \
  | while read -r old; do rm -f -- "$old"; echo "  ancienne sauvegarde supprimée : $old"; done

# ------------------------------------------------------------ 2. code
if [ -n "$MODIFIED$COLLIDING" ]; then
  say "Copie de l'état actuel du serveur avant de le remplacer"
  SAVE="$APP_HOME/zayan_serveur_avant_${STAMP}.tar.gz"
  # Les fichiers supprimés n'ont rien à copier.
  (umask 077; { git_app diff --name-only --diff-filter=d HEAD; printf '%s\n' "$COLLIDING"; } \
     | sed '/^$/d' | tar czf "$SAVE" -C "$BE" -T -)
  chown "$APP_USER": "$SAVE"
  ls -la "$SAVE"
fi

say "Code sur le commit $(git_app log -1 --format='%h' "$SHA")"
git_app reset -q --hard "$SHA"

say "Backend : dépendances, migrations, fichiers statiques"
as_app "cd '$BE' && '$VENV/bin/pip' install -q -r requirements.txt \
  && '$VENV/bin/python' manage.py migrate --noinput \
  && '$VENV/bin/python' manage.py collectstatic --noinput | tail -2"
as_app "cd '$BE' && '$VENV/bin/python' manage.py backfill_deliveries" || echo "  (backfill_deliveries ignoré)"

say "Redémarrage du backend"
systemctl restart "$UWSGI_UNIT"
sleep 2
systemctl --no-pager -l status "$UWSGI_UNIT" | head -6

# ------------------------------------------------------------ 3. frontend
grep -q '^NEXT_PUBLIC_GOOGLE_CLIENT_ID=' "$FE/.env.production" 2>/dev/null \
  || echo "  ATTENTION : NEXT_PUBLIC_GOOGLE_CLIENT_ID absent de $FE/.env.production"

say "Frontend : installation, build, redémarrage (compte $APP_USER)"
as_app "cd '$FE' && npm ci --no-audit --fund=false && npm run build"
as_app "pm2 restart '$PM2_NAME' --update-env && pm2 save"

say "Serveur à jour : $(git_app log -1 --format='%h  %s')"
echo "  sauvegarde de la base : $BACKUP"
