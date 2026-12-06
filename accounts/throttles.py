"""Limites d'essais par adresse IP (spec D2 §2.2).

Les chiffres restent larges : beaucoup de clients mobiles au Sénégal partagent
une même adresse IP. Le cache par défaut est propre à chaque processus, donc
ces limites sont approximatives ; les limites exactes (codes par adresse
e-mail) sont comptées en base, dans accounts/email_codes.py.
"""
from rest_framework.throttling import SimpleRateThrottle


class _IpThrottle(SimpleRateThrottle):
    def get_cache_key(self, request, view):
        return self.cache_format % {"scope": self.scope, "ident": self.get_ident(request)}


class LoginThrottle(_IpThrottle):
    scope = "auth_login"


class SignupThrottle(_IpThrottle):
    scope = "auth_signup"


class CodeThrottle(_IpThrottle):
    scope = "auth_code"
