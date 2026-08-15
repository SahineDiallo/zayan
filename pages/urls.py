from django.urls import path
from .views import home_page, contact_page, vision_page, faq_page

urlpatterns = [
    path("", home_page, name="home"),
    path("contact/", contact_page, name="contact"),
    path("vision/", vision_page, name="vision"),
    path("faq/", faq_page, name="faq"),
]
