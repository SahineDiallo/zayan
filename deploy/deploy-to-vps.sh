#!/usr/bin/env bash
# Deploy the local working tree to zayan-sn.com (95.111.251.144).
# Run from the repo root:  bash deploy/deploy-to-vps.sh
#
# Backend  -> /home/zayan-user/zayan-backend   (Django + uWSGI: uwsgi-zayan.service)
# Frontend -> /home/zayan-user/zayan           (Next.js + PM2, nginx -> :3001)
set -euo pipefail

SSH="root@95.111.251.144"
BE=/home/zayan-user/zayan-backend
FE=/home/zayan-user/zayan
STAMP=$(date +%Y%m%d_%H%M%S)

say() { printf '\n\033[1;35m==> %s\033[0m\n' "$*"; }

# ---------------------------------------------------------------- 0. DB backup
say "DB backup (pre_wave_escrow)"
ssh $SSH "sudo -u postgres pg_dump zayan_db > /home/zayan-user/zayan_db_backup_${STAMP}_pre_wave_escrow.sql && ls -la /home/zayan-user/zayan_db_backup_${STAMP}_pre_wave_escrow.sql"

# ---------------------------------------------------------------- 1. env vars
# Appends the missing keys to the server .env only if absent. Values are read
# from your LOCAL .env so nothing is typed here. Built as one local file and
# sent over a single SSH connection (not one per key) — the flaky link to
# this host makes a dozen back-to-back connections unreliable.
say "Sync new env vars into server .env"
ENV_ADDITIONS=$(mktemp)
trap 'rm -f "$ENV_ADDITIONS"' EXIT
: > "$ENV_ADDITIONS"
for k in GOOGLE_CLIENT_ID GOOGLE_CLIENT_SECRET FRONTEND_URL WAVE_API_BASE WAVE_API_KEY WAVE_REQUEST_SIGNING_SECRET WAVE_WEBHOOK_SECRET ANTHROPIC_API_KEY ZAYAN_SUBSCRIPTION_PAYOUT_MSISDN ZAYAN_OPS_MSISDN SENTRY_DSN SUBSCRIPTION_GRACE_DAYS SENDMAKO_WEBHOOK_SECRET GEMINI_API_KEY LLM_PROVIDER USE_OBJECT_STORAGE CONTABO_ACCESS_KEY CONTABO_SECRET_KEY CONTABO_BUCKET_NAME CONTABO_ENDPOINT_URL CONTABO_REGION CONTABO_TENANT_ID; do
  line=$(grep -E "^${k}=" .env || true)
  [ -z "$line" ] && { echo "  ! $k not in local .env — skipping"; continue; }
  # FRONTEND_URL must be the public site in prod, not localhost
  [ "$k" = "FRONTEND_URL" ] && line="FRONTEND_URL=https://zayan-sn.com"
  printf '%s\n' "$line" >> "$ENV_ADDITIONS"
  echo "  ok $k"
done
if [ -s "$ENV_ADDITIONS" ]; then
  ssh $SSH "while IFS= read -r line; do [ -z \"\$line\" ] && continue; k=\"\${line%%=*}\"; grep -q \"^\${k}=\" ${BE}/.env || echo \"\$line\" >> ${BE}/.env; done" < "$ENV_ADDITIONS"
fi
rm -f "$ENV_ADDITIONS"
trap - EXIT

# ---------------------------------------------------------------- 2. backend code
say "rsync backend"
rsync -az --stats \
  --exclude='.git' --exclude='venv' --exclude='.venv' --exclude='frontend' \
  --exclude='deploy' --exclude='media' --exclude='staticfiles' --exclude='static/CACHE' \
  --exclude='__pycache__' --exclude='*.pyc' --exclude='.env' --exclude='.env.*' \
  --exclude='db.sqlite3' --exclude='.DS_Store' \
  ./ $SSH:$BE/

# ---------------------------------------------------------------- 3. backend build
say "backend: pip / migrate / collectstatic"
ssh $SSH "cd $BE && sudo -u zayan-user .venv/bin/pip install -q -r requirements.txt \
  && sudo -u zayan-user .venv/bin/python manage.py migrate --noinput \
  && sudo -u zayan-user .venv/bin/python manage.py backfill_deliveries \
  && sudo -u zayan-user .venv/bin/python manage.py collectstatic --noinput | tail -2"

say "restart uWSGI"
ssh $SSH "systemctl restart uwsgi-zayan && sleep 2 && systemctl --no-pager -l status uwsgi-zayan | head -6"

# ---------------------------------------------------------------- 4. frontend code
say "rsync frontend"
rsync -az --delete --stats \
  --exclude='node_modules' --exclude='.next' --exclude='.env' --exclude='.env.*' \
  --exclude='.DS_Store' \
  ./frontend/ $SSH:$FE/

# ensure the public Google client id is present for the build
ssh $SSH "grep -q '^NEXT_PUBLIC_GOOGLE_CLIENT_ID=' ${FE}/.env.production || echo 'NEXT_PUBLIC_GOOGLE_CLIENT_ID=$(grep -E '^NEXT_PUBLIC_GOOGLE_CLIENT_ID=' frontend/.env.local | cut -d= -f2-)' >> ${FE}/.env.production; cat ${FE}/.env.production"

# ---------------------------------------------------------------- 5. frontend build
# Runs as root — PM2 (zayan-frontend) is owned by root, and past builds left
# root-owned files under node_modules that zayan-user can't overwrite.
say "frontend: npm ci / build / pm2 restart"
ssh $SSH "cd $FE && chown -R root:root node_modules 2>/dev/null; npm ci --no-audit --fund=false && npm run build && pm2 restart zayan-frontend --update-env && pm2 save"

# ---------------------------------------------------------------- 6. smoke
say "smoke test"
curl -fsS -o /dev/null -w "  /api/plans/                 -> %{http_code}\n"           https://zayan-sn.com/api/plans/ || true
curl -fsS -o /dev/null -w "  /api/webhooks/wave/ (GET)    -> %{http_code} (want 405)\n" https://zayan-sn.com/api/webhooks/wave/ || true
curl -fsS -o /dev/null -w "  /                            -> %{http_code}\n"           https://zayan-sn.com/ || true
curl -fsS -o /dev/null -w "  /devenir-vendeur             -> %{http_code}\n"           https://zayan-sn.com/devenir-vendeur || true
say "done — now register the Wave webhook (portal) and run the 100 F test"
