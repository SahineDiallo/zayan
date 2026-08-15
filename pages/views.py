from django.shortcuts import render
from catalog.models import Product, Category


def home_page(request):
    categories = Category.objects.filter(is_active=True)
    featured_products = Product.objects.filter(is_active=True)

    return render(request, "home.html", {
        "categories": categories,
        "featured_products": featured_products
    })


def contact_page(request):
    return render(request, "contact.html")


def vision_page(request):
    return render(request, "vision.html")


def faq_page(request):
    return render(request, "faq.html")
