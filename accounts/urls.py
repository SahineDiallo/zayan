from django.urls import path

from . import views

urlpatterns = [
    path('csrf/', views.csrf, name='accounts-csrf'),
    path('login/', views.login_view, name='accounts-login'),
    path('google/', views.google_auth, name='accounts-google'),
    path('logout/', views.logout_view, name='accounts-logout'),
    path('me/', views.me, name='accounts-me'),
    path('change-password/', views.change_password, name='accounts-change-password'),
]
