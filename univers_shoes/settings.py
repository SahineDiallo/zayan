from pathlib import Path
import os
from decimal import Decimal
from dotenv import load_dotenv
from django.urls import reverse_lazy
from datetime import timedelta

BASE_DIR = Path(__file__).resolve().parent.parent

load_dotenv(os.path.join(BASE_DIR, ".env"))


# Quick-start development settings - unsuitable for production
# See https://docs.djangoproject.com/en/6.0/howto/deployment/checklist/

SECRET_KEY = os.getenv("SECRET_KEY")
DEBUG = os.getenv("DEBUG", "False").lower() == "true"


ALLOWED_HOSTS = [h.strip() for h in os.getenv("ALLOWED_HOSTS", "").split(",") if h.strip()]
if DEBUG:
    # Sous-domaines locaux (zayan.localhost, app.zayan.localhost…), acceptés
    # par Django lui-même en développement quand ALLOWED_HOSTS est vide.
    ALLOWED_HOSTS.append(".localhost")
SITE_URL = os.getenv("SITE_URL")

# Notifications push de l'espace boutique (vendors/webpush.py) : clés VAPID
# générées par « manage.py generate_vapid_keys ». Sans elles, aucun envoi.
VAPID_PUBLIC_KEY = os.getenv("VAPID_PUBLIC_KEY", "").strip()
VAPID_PRIVATE_KEY = os.getenv("VAPID_PRIVATE_KEY", "").strip()
VAPID_SUBJECT = os.getenv("VAPID_SUBJECT", "mailto:contact@zayan-sn.com").strip()

# Application definition

INSTALLED_APPS = [
    'unfold', 
    'unfold.contrib.filters', 
    'unfold.contrib.forms', 
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',
    
    'corsheaders',
    'rest_framework',
    'django_filters',
    'storages',

    'accounts',
    'vendors',
    'catalog',
    'cart',
    'invoicing',
    'storefront',
    "pages",
]

AUTH_USER_MODEL = 'accounts.User'

AUTHENTICATION_BACKENDS = [
    'accounts.backends.PhoneOrUsernameBackend',
    'django.contrib.auth.backends.ModelBackend',
]

MIDDLEWARE = [
    'corsheaders.middleware.CorsMiddleware',
    'django.middleware.security.SecurityMiddleware',
    'whitenoise.middleware.WhiteNoiseMiddleware',
    # Compresse le JSON de l'API (souvent 5 à 10 fois plus léger sur mobile).
    # Django protège contre l'attaque BREACH en ajoutant un remplissage aléatoire.
    'django.middleware.gzip.GZipMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
]

ROOT_URLCONF = 'univers_shoes.urls'

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [BASE_DIR / "templates"],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
                'catalog.context_processors.pending_orders_count',
            ],
        },
    },
]

WSGI_APPLICATION = 'univers_shoes.wsgi.application'


# Database
# https://docs.djangoproject.com/en/6.0/ref/settings/#databases

DB_ENGINE = os.getenv("DB_ENGINE", "postgres")

if DB_ENGINE == "sqlite":
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.sqlite3",
            "NAME": BASE_DIR / "db.sqlite3",
        }
    }
else:
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.postgresql",
            "NAME": os.getenv("DB_NAME"),
            "USER": os.getenv("DB_USER"),
            "PASSWORD": os.getenv("DB_PASSWORD"),
            "HOST": os.getenv("DB_HOST"),
            "PORT": os.getenv("DB_PORT"),
        }
    }

SESSION_ENGINE = "django.contrib.sessions.backends.db"
SESSION_COOKIE_NAME = "sessionid"
SESSION_COOKIE_AGE = 86400 * 7  # 7 days (not 30 min!)
SESSION_EXPIRE_AT_BROWSER_CLOSE = False  # ← CRITICAL: Must be False for persistence
SESSION_SAVE_EVERY_REQUEST = True  # ← Refresh session on every request

if DEBUG:
    # ⚠️ For local dev (http://localhost:3000 → http://localhost:8000)
    # We CANNOT use SameSite=None without HTTPS, so we use Lax + domain trick
    SESSION_COOKIE_SAMESITE = None  # ← Set to None (not 'None' string!)
    SESSION_COOKIE_SECURE = False   # ← False because we're on HTTP
    SESSION_COOKIE_HTTPONLY = False  # ← False to allow JS to see it (for debugging)
    SESSION_COOKIE_DOMAIN = None    # ← Let Django auto-detect
    
    CSRF_COOKIE_SAMESITE = None
    CSRF_COOKIE_SECURE = False
    CSRF_COOKIE_HTTPONLY = False
else:
    # Production settings (with HTTPS)
    SESSION_COOKIE_SAMESITE = 'None'
    SESSION_COOKIE_SECURE = True
    SESSION_COOKIE_HTTPONLY = True
    
    CSRF_COOKIE_SAMESITE = 'None'
    CSRF_COOKIE_SECURE = True
    CSRF_COOKIE_HTTPONLY = False

# TLS is terminated at nginx; it forwards the real scheme in this header
# (set unconditionally in the site config, so a client can't spoof it).
# Without this Django sees every request as http → request.is_secure() is
# False → the admin's CSRF referer/origin check compares against http://…
# and fails with "CSRF verification failed" over HTTPS.
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")


CORS_ALLOW_CREDENTIALS = True
CORS_EXPOSE_HEADERS = ['Set-Cookie']

PRODUCTION_DOMAIN = "zayan-sn.com"
PRODUCTION_URL = f"https://{PRODUCTION_DOMAIN}"
# Add CORS headers
CORS_ALLOW_HEADERS = [
    'accept',
    'accept-encoding',
    'authorization',
    'content-type',
    'dnt',
    'origin',
    'user-agent',
    'x-csrftoken',
    'x-requested-with',
]
# CORS settings - UPDATE THESE
CORS_ALLOWED_ORIGINS = [
    # Développement
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:3010",
    "http://127.0.0.1:3010",
    "http://localhost:8000",
    "http://127.0.0.1:8000",

    # Production
    f"https://{PRODUCTION_DOMAIN}",
    "https://www.zayan-sn.com",
    # marchands.zayan-sn.com — a separate static marketing site (raw HTML/JS,
    # no build step) that fetch()es /api/public/marketing-stats/ client-side.
    "https://marchands.zayan-sn.com",
]

# Sous-domaines servis par le frontend : le site de chaque boutique
# ({slug}.zayan-sn.com) et l'espace des établissements (app.zayan-sn.com)
# appellent l'API depuis le navigateur, donc depuis une autre origine que
# zayan-sn.com. En développement, les navigateurs envoient *.localhost vers
# la machine locale, sur un ou plusieurs niveaux (awa.localhost:3000,
# app.zayan.localhost:3000). Voir aussi CSRF_TRUSTED_ORIGINS.
CORS_ALLOWED_ORIGIN_REGEXES = [r"^https://[a-z0-9-]+\.zayan-sn\.com$"]
if DEBUG:
    CORS_ALLOWED_ORIGIN_REGEXES.append(r"^http://([a-z0-9-]+\.)+localhost:3000$")

# Si vous utilisez CORS_ALLOW_ALL_ORIGINS pendant le développement uniquement
# CORS_ALLOW_ALL_ORIGINS = False  # Mettre à False en production

# CSRF settings
CSRF_TRUSTED_ORIGINS = [
    # Développement
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:3010",
    "http://127.0.0.1:3010",
    "http://localhost:8000",
    "http://127.0.0.1:8000",

    # Production
    f"https://{PRODUCTION_DOMAIN}",
    "https://www.zayan-sn.com",
    "https://marchands.zayan-sn.com",
    # Sous-domaines : un client connecté passe commande dans le site d'une
    # boutique, les marchands travaillent sur app.zayan-sn.com. Ces requêtes
    # portent la session de zayan-sn.com, et Django vérifie alors leur origine.
    f"https://*.{PRODUCTION_DOMAIN}",
]
if DEBUG:
    CSRF_TRUSTED_ORIGINS.append("http://*.localhost:3000")


# Password validation
# https://docs.djangoproject.com/en/6.0/ref/settings/#auth-password-validators

AUTH_PASSWORD_VALIDATORS = [
    {
        'NAME': 'django.contrib.auth.password_validation.UserAttributeSimilarityValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.MinimumLengthValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.CommonPasswordValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.NumericPasswordValidator',
    },
]

REST_FRAMEWORK = {
    'DEFAULT_PERMISSION_CLASSES': [
        'rest_framework.permissions.AllowAny',
    ],
    'DEFAULT_AUTHENTICATION_CLASSES': [
        'rest_framework.authentication.SessionAuthentication',
    ],
    'DEFAULT_RENDERER_CLASSES': [
        'rest_framework.renderers.JSONRenderer',
    ],

    # Nombre de serveurs mandataires devant Django (nginx : 1). Les limites
    # d'essais prennent alors l'adresse ajoutée par nginx à X-Forwarded-For, et
    # non ce que le client y a écrit. Avec Cloudflare devant nginx : 2.
    'NUM_PROXIES': int(os.getenv('DRF_NUM_PROXIES', '1')),
    # Limites d'essais de l'authentification (accounts/throttles.py).
    'DEFAULT_THROTTLE_RATES': {
        'auth_login': '20/min',
        'auth_signup': '30/hour',
        'auth_code': '30/min',
    },
    # ✅ PAGINATION SETTINGS
    'DEFAULT_PAGINATION_CLASS': 'rest_framework.pagination.PageNumberPagination',
    'PAGE_SIZE': 20, 
    'DEFAULT_FILTER_BACKENDS': [
        'django_filters.rest_framework.DjangoFilterBackend',
        'rest_framework.filters.SearchFilter',
        'rest_framework.filters.OrderingFilter',
    ],
}




LANGUAGE_CODE = 'fr'

TIME_ZONE = 'Africa/Dakar'

USE_I18N = True

USE_TZ = True


# Static files (CSS, JavaScript, Images)
# https://docs.djangoproject.com/en/6.0/howto/static-files/

STATIC_URL = "/static/"
STATICFILES_DIRS = [BASE_DIR / "static"]
STATIC_ROOT = BASE_DIR / "staticfiles"

USE_OBJECT_STORAGE = os.getenv("USE_OBJECT_STORAGE", "False") == "True"

if USE_OBJECT_STORAGE:
    AWS_ACCESS_KEY_ID = os.getenv("CONTABO_ACCESS_KEY")
    AWS_SECRET_ACCESS_KEY = os.getenv("CONTABO_SECRET_KEY")
    AWS_STORAGE_BUCKET_NAME = os.getenv("CONTABO_BUCKET_NAME", "zayan-bucket")
    AWS_S3_ENDPOINT_URL = os.getenv("CONTABO_ENDPOINT_URL", "https://usc1.contabostorage.com")
    AWS_S3_REGION_NAME = os.getenv("CONTABO_REGION", "us-central")
    AWS_DEFAULT_ACL = "public-read"
    AWS_QUERYSTRING_AUTH = False
    AWS_S3_FILE_OVERWRITE = False
    AWS_S3_ADDRESSING_STYLE = "path"
    # Contabo's PUBLIC object URLs are routed as "<tenant-id>:<bucket>" (an HTTP
    # routing convention of theirs, not a real S3 bucket name — boto3 rejects the
    # colon as invalid, so the real API calls above use the plain bucket name;
    # only the public URL needs this tenant-id prefix).
    CONTABO_TENANT_ID = os.getenv("CONTABO_TENANT_ID")
    AWS_S3_CUSTOM_DOMAIN = (
        f"{AWS_S3_ENDPOINT_URL.removeprefix('https://').removeprefix('http://')}"
        f"/{CONTABO_TENANT_ID}:{AWS_STORAGE_BUCKET_NAME}"
    )

    STORAGES = {
        "default": {"BACKEND": "storages.backends.s3.S3Storage"},
        "staticfiles": {"BACKEND": "whitenoise.storage.CompressedManifestStaticFilesStorage"},
    }

    MEDIA_URL = f"https://{AWS_S3_CUSTOM_DOMAIN}/"
else:
    STORAGES = {
        "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
        "staticfiles": {"BACKEND": "whitenoise.storage.CompressedManifestStaticFilesStorage"},
    }

    MEDIA_URL = "/media/"
    MEDIA_ROOT = BASE_DIR / "media"

LOGIN_URL = "/admin/login/"
LOGIN_REDIRECT_URL = "/zayan-administrateur/"
LOGOUT_REDIRECT_URL = "/admin/login/"



PAYDUNYA_MODE = os.getenv("PAYDUNYA_MODE", "test")

PAYDUNYA_MASTER_KEY = os.getenv("PAYDUNYA_MASTER_KEY")
PAYDUNYA_PRIVATE_KEY = os.getenv("PAYDUNYA_PRIVATE_KEY")
PAYDUNYA_PUBLIC_KEY = os.getenv("PAYDUNYA_PUBLIC_KEY")
PAYDUNYA_TOKEN = os.getenv("PAYDUNYA_TOKEN")

# Dictionnaire EXACT attendu par la lib PayDunya
PAYDUNYA_KEYS = {
    "PAYDUNYA-MASTER-KEY": PAYDUNYA_MASTER_KEY,
    "PAYDUNYA-PRIVATE-KEY": PAYDUNYA_PRIVATE_KEY,
    "PAYDUNYA-PUBLIC-KEY": PAYDUNYA_PUBLIC_KEY,
    "PAYDUNYA-TOKEN": PAYDUNYA_TOKEN,
}

def get_pending_orders_count(request):
    """Get count of pending orders for the badge."""
    try:
        from catalog.models import Order
        from django.db.models import Q
        
        count = Order.objects.filter(
            Q(status='PENDING') | Q(status='CONFIRMED'),
            payment_status='PENDING'
        ).count()
        
        return count if count > 0 else ""
    except Exception:
        return ""


UNFOLD = {
    "SITE_TITLE": "Univers Cosmetics Admin",
    "SITE_HEADER": "Univers Cosmetics",
    "SITE_SYMBOL": "🧴",
    "SITE_ICON": {
        "light": lambda request: "/static/logo-light.svg",
        "dark": lambda request: "/static/logo-dark.svg",
    },
    "SITE_LOGO": {
        "light": lambda request: "/static/logo-full-light.svg",
        "dark": lambda request: "/static/logo-full-dark.svg",
    },
    "SHOW_HISTORY": True,
    "SHOW_VIEW_ON_SITE": True,
    "COLORS": {
        "primary": {
            "50": "250 245 255",
            "100": "243 232 255",
            "200": "233 213 255",
            "300": "216 180 254",
            "400": "192 132 252",
            "500": "168 85 247",
            "600": "147 51 234",
            "700": "126 34 206",
            "800": "107 33 168",
            "900": "88 28 135",
        },
    },
    "SIDEBAR": {
        "show_search": True,
        "show_all_applications": True,
        "navigation": [
            {
                "title": "Navigation",
                "items": [
                    {
                        "title": "Dashboard",
                        "icon": "dashboard",
                        "link": reverse_lazy("admin:index"),
                    },
                    {
                        "title": "Commandes",
                        "icon": "shopping_cart",
                        "link": reverse_lazy("admin:catalog_order_changelist"),
                        "badge": lambda request: get_pending_orders_count(request),
                    },
                    {
                        "title": "Products",
                        "icon": "inventory_2",
                        "link": reverse_lazy("admin:catalog_product_changelist"),
                    },
                    {
                        "title": "Categories",
                        "icon": "category",
                        "link": reverse_lazy("admin:catalog_category_changelist"),
                    },
                    {
                        "title": "Variants",
                        "icon": "layers",
                        "link": reverse_lazy("admin:catalog_productvariant_changelist"),
                    },
                ],
            },
        ],
    },
}


GOOGLE_CLIENT_ID = os.getenv("GOOGLE_CLIENT_ID")

# Envoi d'e-mails (inscription par e-mail, mot de passe oublié — spec D2 §2.2).
# Sans EMAIL_HOST en production, l'inscription par e-mail reste coupée et seul
# Google est proposé ; en DEBUG, les e-mails s'écrivent dans le journal.
EMAIL_HOST = os.getenv("EMAIL_HOST", "")
EMAIL_PORT = int(os.getenv("EMAIL_PORT", "587"))
EMAIL_HOST_USER = os.getenv("EMAIL_HOST_USER", "")
EMAIL_HOST_PASSWORD = os.getenv("EMAIL_HOST_PASSWORD", "")
EMAIL_USE_TLS = os.getenv("EMAIL_USE_TLS", "True").lower() == "true"
EMAIL_TIMEOUT = 15
DEFAULT_FROM_EMAIL = os.getenv("DEFAULT_FROM_EMAIL", "Zayan <no-reply@zayan-sn.com>")
if DEBUG and not EMAIL_HOST:
    EMAIL_BACKEND = "django.core.mail.backends.console.EmailBackend"
EMAIL_AUTH_ENABLED = bool(EMAIL_HOST) or DEBUG

# Anthropic (Claude) — powers the vendor "Suggérer avec l'IA" product-description
# button. When unset the endpoint returns 503 and the UI simply hides / errors
# gracefully; nothing else depends on it.
ANTHROPIC_API_KEY = os.getenv("ANTHROPIC_API_KEY")
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")
# The WhatsApp assistant's model provider (catalog/services/llm_provider.py):
# "gemini" (free tier, default) until there's an Anthropic budget, then
# "claude" — the tool-use loop in catalog/services/assistant.py is identical
# either way.
LLM_PROVIDER = os.getenv("LLM_PROVIDER", "gemini")

# Ops alerting — a WhatsApp number that gets pinged on money-path failures
# (failed payout / webhook / refund) and new disputes.
ZAYAN_OPS_MSISDN = os.getenv("ZAYAN_OPS_MSISDN")

# Days a lapsed subscription keeps its storefront visible before it's hidden.
SUBSCRIPTION_GRACE_DAYS = int(os.getenv("SUBSCRIPTION_GRACE_DAYS", "3"))

# Wave deducts its own transfer fee when Zayan pays a vendor out
# (catalog.services.settlement -> wave.create_payout). Added on top of the
# customer's checkout total (catalog.wave_views.create_wave_checkout) so the
# vendor still receives their full product subtotal — Zayan's wallet (and the
# vendor's payout) never absorbs this fee.
WAVE_PAYOUT_FEE_RATE = Decimal(os.getenv("WAVE_PAYOUT_FEE_RATE", "0.01"))

# Journal : les erreurs du serveur (500 et leur trace) vont sur la sortie
# d'erreur, que uWSGI écrit dans /var/log/uwsgi/zayan.log. Sans ce réglage,
# Django ne les montre que si DEBUG est vrai, sinon il les envoie par e-mail aux
# ADMINS (aucun n'est déclaré) : une panne en production ne laissait aucune trace.
# Les refus ordinaires (4xx) restent hors du journal.
LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {
        "simple": {"format": "{asctime} {levelname} {name} : {message}", "style": "{"},
    },
    "handlers": {
        "console": {"class": "logging.StreamHandler", "formatter": "simple"},
    },
    "loggers": {
        "django": {"handlers": ["console"], "level": "WARNING", "propagate": False},
        "django.request": {"handlers": ["console"], "level": "ERROR", "propagate": False},
    },
}

# Sentry — optional. Only initialised when SENTRY_DSN is set.
SENTRY_DSN = os.getenv("SENTRY_DSN")
if SENTRY_DSN:
    try:
        import sentry_sdk
        from sentry_sdk.integrations.django import DjangoIntegration
        from sentry_sdk.integrations.logging import LoggingIntegration

        sentry_sdk.init(
            dsn=SENTRY_DSN,
            environment=os.getenv("SENTRY_ENV", "production"),
            integrations=[
                DjangoIntegration(),
                LoggingIntegration(level=None, event_level="ERROR"),
            ],
            traces_sample_rate=float(os.getenv("SENTRY_TRACES_SAMPLE_RATE", "0")),
            send_default_pii=False,
        )
    except Exception:  # noqa: BLE001 — never let telemetry break boot
        pass

SENDMAKO_API_KEY = os.getenv("SENDMAKO_API_KEY")
SENDMAKO_API_URL = os.getenv("SENDMAKO_API_URL", "https://sendmako.com/api/send-message")
SENDMAKO_SESSION_ID = os.getenv("SENDMAKO_SESSION_ID")
# Verifies the X-Sendmako-Signature header on the inbound webhook
# (catalog/services/whatsapp.py verify_webhook_signature). Set in the
# Sendmako dashboard under Webhooks.
SENDMAKO_WEBHOOK_SECRET = os.getenv("SENDMAKO_WEBHOOK_SECRET")
SENDMAKO_DECRYPT_MEDIA_URL = os.getenv(
    "SENDMAKO_DECRYPT_MEDIA_URL", "https://sendmako.com/api/decrypt-media"
)
# Numéro WhatsApp de la session Sendmako (format local, 9 chiffres), auquel
# les vendeurs écrivent à l'assistant. Affiché dans Paramètres pour relier
# un WhatsApp ; vide, la page dit seulement « le numéro de l'assistant ».
WHATSAPP_ASSISTANT_NUMBER = os.getenv("WHATSAPP_ASSISTANT_NUMBER", "")

# Public URL of the Next.js frontend — used to build Wave success/error redirect
# URLs (Wave requires https for those in production).
FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:3000")

# Subscription revenue lands in the API-key wallet (shared), then is swept to
# this Wave number. Set to a dedicated Zayan number until Zayan has its own
# Wave Business account / aggregated-merchant id.
ZAYAN_SUBSCRIPTION_PAYOUT_MSISDN = os.getenv("ZAYAN_SUBSCRIPTION_PAYOUT_MSISDN", "781695704")

# Wave — orders escrow flow. WAVE_API_KEY is a *_prod_* key: it moves real money.
WAVE_API_BASE = os.getenv("WAVE_API_BASE", "https://api.wave.com")
WAVE_API_KEY = os.getenv("WAVE_API_KEY")
WAVE_REQUEST_SIGNING_SECRET = os.getenv("WAVE_REQUEST_SIGNING_SECRET")
WAVE_WEBHOOK_SECRET = os.getenv("WAVE_WEBHOOK_SECRET")

# Wave's fixed set of webhook source IPs (all /32). Requests to the webhook
# endpoint from anything else are rejected.
WAVE_WEBHOOK_IPS = {
    "104.155.43.220", "34.140.23.175", "34.22.138.147", "34.76.157.22",
    "34.78.253.137", "34.79.119.200", "35.189.207.30", "35.195.255.192",
    "35.205.122.113", "35.205.190.121", "35.233.61.130", "35.240.61.196",
    "35.240.75.65", "35.241.190.127", "35.241.219.1",
}
