#!/usr/bin/env bash
# Partie serveur du déploiement, lancée en root par deploy-teammate.sh :
#   sudo -H bash ~/deploy-staging/remote-deploy.sh /home/teammate/deploy-staging
#
# Le serveur héberge aussi LifeBeauty : ce script ne touche qu'à ZAYAN, dont
# tout appartient au compte zayan-user. Les dossiers ne sont pas devinés : ils
# sont lus dans la config uWSGI (backend) et dans PM2 (frontend), puis affichés
# et confirmés avant toute modification.
set -euo pipefail

STAGE="${1:?dossier envoye manquant}"
APP_USER=zayan-user
APP_HOME=$(getent passwd "$APP_USER" | cut -d: -f6)
UWSGI_UNIT=uwsgi-zayan
STAMP=$(date +%Y%m%d_%H%M%S)

say()  { printf '\n\033[1;35m==> %s\033[0m\n' "$*"; }
die()  { printf '\n\033[1;31mARRÊT : %s\033[0m\n' "$*"; exit 1; }
as_app() { sudo -iu "$APP_USER" bash -lc "source ~/.nvm/nvm.sh >/dev/null 2>&1 || true; $*"; }

[ "$(id -u)" -eq 0 ] || die "ce script doit tourner avec sudo"
[ -n "$APP_HOME" ] || die "compte $APP_USER introuvable"
[ -f "$STAGE/backend/manage.py" ]     || die "backend absent de $STAGE"
[ -f "$STAGE/frontend/package.json" ] || die "frontend absent de $STAGE"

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

# Base : nom lu dans le .env du backend.
DB_NAME=$(grep -E '^\s*(DB_NAME|POSTGRES_DB)\s*=' "$BE/.env" 2>/dev/null | head -1 | sed -E 's/^[^=]*=\s*//; s/["'\'' ]//g' || true)
[ -n "$DB_NAME" ] || DB_NAME=zayan_db

echo "  uWSGI    : $UWSGI_UNIT ${INI:+($INI)}"
echo "  backend  : $BE"
echo "  python   : $VENV"
echo "  frontend : $FE (PM2 « $PM2_NAME », compte $APP_USER)"
echo "  base     : $DB_NAME"
read -r -p $'\nCes dossiers sont bien ceux de ZAYAN ? Continuer (o/N) ' ok
[ "$ok" = "o" ] || [ "$ok" = "O" ] || die "annulé, rien n'a été modifié"

# ------------------------------------------------------------ 1. sauvegarde
say "Sauvegarde de la base"
BACKUP="$APP_HOME/zayan_db_backup_${STAMP}.sql"
sudo -u postgres pg_dump "$DB_NAME" > "$BACKUP" || die "sauvegarde impossible, rien n'a été modifié"
chown "$APP_USER": "$BACKUP"
chmod 600 "$BACKUP"   # serveur partagé : la sauvegarde ne doit être lisible que par zayan-user
ls -la "$BACKUP"

# ------------------------------------------------------------ 2. backend
APP_GROUP=$(id -gn "$APP_USER")
say "Copie du backend"
rsync -rlt --stats --chown="$APP_USER:$APP_GROUP" "$STAGE/backend/" "$BE/"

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
say "Copie du frontend"
rsync -rlt --delete --stats --chown="$APP_USER:$APP_GROUP" \
  --exclude='node_modules' --exclude='.next' --exclude='.env' --exclude='.env.*' \
  "$STAGE/frontend/" "$FE/"
grep -q '^NEXT_PUBLIC_GOOGLE_CLIENT_ID=' "$FE/.env.production" 2>/dev/null \
  || echo "  ATTENTION : NEXT_PUBLIC_GOOGLE_CLIENT_ID absent de $FE/.env.production"

say "Frontend : installation, build, redémarrage (compte $APP_USER)"
as_app "cd '$FE' && npm ci --no-audit --fund=false && npm run build"
as_app "pm2 restart '$PM2_NAME' --update-env && pm2 save"

say "Serveur à jour (sauvegarde : $BACKUP)"
