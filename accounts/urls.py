from django.urls import path

from . import views

urlpatterns = [
    path('csrf/', views.csrf, name='accounts-csrf'),
    path('register/', views.register, name='accounts-register'),
    path('login/', views.login_view, name='accounts-login'),
    path('logout/', views.logout_view, name='accounts-logout'),
    path('me/', views.me, name='accounts-me'),
    path('change-password/', views.change_password, name='accounts-change-password'),
]
