from django.urls import path
from .views import dashboard_page
from .api import dashboard_stats_api

urlpatterns = [
    path("", dashboard_page),
    path("api/stats/", dashboard_stats_api),
]
