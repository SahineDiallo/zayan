from django.db.models import Q
from catalog.models import Order

def pending_orders_count(request):
    try:
        count = Order.objects.filter(
            Q(status='PENDING') | Q(status='CONFIRMED'),
            payment_status='PENDING'
        ).count()
        
        return {'pending_orders_count': count}
    except Exception:
        return {'pending_orders_count': 0}