from django.http import JsonResponse
from orders.models import Order
from django.db.models import Sum, Count
from django.utils.dateparse import parse_date
from django.contrib.auth.decorators import login_required, user_passes_test
from django.views.decorators.http import require_GET


@login_required
@user_passes_test(lambda u: u.is_staff or u.is_superuser)
@require_GET
def dashboard_stats_api(request):

    start = request.GET.get("start")
    end = request.GET.get("end")

    qs = Order.objects.all()

    if start:
        qs = qs.filter(created_at__date__gte=parse_date(start))
    if end:
        qs = qs.filter(created_at__date__lte=parse_date(end))

    total_sales = qs.filter(status="paid").aggregate(Sum("total"))["total__sum"] or 0
    total_orders = qs.count()

    by_status = qs.values("status").annotate(count=Count("id"))

    last7 = qs.extra({"day":"date(created_at)"}) \
                .values("day") \
                .annotate(total=Sum("total"))

    return JsonResponse({
        "total_sales": total_sales,
        "total_orders": total_orders,
        "by_status": list(by_status),
        "last7days": list(last7)
    })
