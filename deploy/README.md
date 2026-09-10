# Zayan deploy — zayan-sn.com (95.111.251.144)

Single VPS. Deploys are **rsync from the local working tree** (the server dirs
are not git repos).

| | Path | Runtime |
|---|---|---|
| Backend | `/home/zayan-user/zayan-backend` | Django + uWSGI — `systemctl restart uwsgi-zayan`, venv `.venv` |
| Frontend | `/home/zayan-user/zayan` | Next.js + PM2 (`pm2 restart all`), nginx proxies `127.0.0.1:3001` |
| nginx | `/etc/nginx/sites-available/zayan-sn.com` | one domain: `/api/` `/zayan-administrateur/` `/media/` `/static/` `/categories/` `/payments/` → Django; `/` → Next |
| DB | Postgres `zayan_db` | pre-deploy dump to `/home/zayan-user/zayan_db_backup_<ts>_pre_<feature>.sql` |

## Deploy

```bash
bash deploy/deploy-to-vps.sh
```

Does, in order: DB backup → append missing env vars to server `.env` (values
read from local `.env`, `FRONTEND_URL` forced to `https://zayan-sn.com`) →
rsync backend → pip/migrate/collectstatic → restart uWSGI → rsync frontend →
npm ci/build → `pm2 restart all` → smoke test.

Migrations this deploy runs: `accounts/0003` (phone nullable + `''`→NULL),
`vendors/0009` (plan/subscription fields), `catalog/0012` (Wave fields +
`WaveWebhookEvent`). All additive.

## Manual, one-time (Wave Business Portal — I can't do these)

1. **Webhook**: Developers → Webhooks → add `https://zayan-sn.com/api/webhooks/wave/`,
   strategy **Signing Secret**, events `checkout.session.completed` +
   `checkout.session.payment_failed`. Put the `wave_sn_WHS_…` it shows into
   the server `.env` as `WAVE_WEBHOOK_SECRET` (the script copies whatever is
   in your local `.env` — make sure that one matches the URL above).
2. **API-key IP allowlist** (optional but recommended): add `95.111.251.144/32`.
3. **Business name** on the wallet currently shows "ELJ Global Services" to
   payers — change to "Zayan" if wanted.

## The 100 F live test (real money — prod key)

1. `https://zayan-sn.com/boutique` → add a ~100 F item → checkout → **Payer avec Wave**
2. Pay from the Wave app on `+221 78 821 02 21`
3. Expect: redirect to `/commande/succes` = "payée"; Django admin
   `Événement webhook Wave` has a row; order `PAID`/`CONFIRMED`; WhatsApp to
   buyer + vendor
4. Refund when done: Django admin, or `POST /v1/checkout/sessions/<id>/refund`

## Known caveat shipped in this deploy

`/connexion` is removed — sign-up/in is Google-only. Any existing prod vendor
who used phone+password no longer has a login screen (`/accounts/login/` API
still works but is unlinked). Rework to email-based staff invites is the
pending follow-up.
