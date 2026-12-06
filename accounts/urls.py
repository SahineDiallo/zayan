from django.urls import path

from . import views

urlpatterns = [
    path('csrf/', views.csrf, name='accounts-csrf'),
    path('login/', views.login_view, name='accounts-login'),
    path('google/', views.google_auth, name='accounts-google'),
    path('logout/', views.logout_view, name='accounts-logout'),
    path('me/', views.me, name='accounts-me'),
    path('change-password/', views.change_password, name='accounts-change-password'),
    path('methods/', views.auth_methods, name='accounts-methods'),
    path('signup/', views.signup, name='accounts-signup'),
    path('verify-email/', views.verify_email, name='accounts-verify-email'),
    path('resend-code/', views.resend_code, name='accounts-resend-code'),
    path('password-reset/', views.password_reset, name='accounts-password-reset'),
    path('password-reset/confirm/', views.password_reset_confirm, name='accounts-password-reset-confirm'),
]
