from django.urls import path
from .views import paydunya_checkout, paydunya_ipn, payment_failed_page

urlpatterns = [
    path("paydunya/<int:order_id>/", paydunya_checkout, name="paydunya_checkout"),
    path("paydunya/ipn/", paydunya_ipn, name="paydunya_ipn"),
    path("failed/", payment_failed_page, name="payment_failed"),
]
