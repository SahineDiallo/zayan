from django.shortcuts import render, redirect, get_object_or_404
from orders.models import Order
from .paydunya_service import create_invoice
from django.views.decorators.csrf import csrf_exempt
from django.http import HttpResponse
import hashlib
from django.conf import settings
from notifications.sms import send_order_confirmation


def paydunya_checkout(request, order_id):

    order = get_object_or_404(Order, id=order_id)

    invoice = create_invoice(order)

    if not invoice:
        return redirect(f"/orders/checkout/")

    payment_url = (
        invoice.get("invoice_url")
        or invoice.get("response_url")
        or invoice.get("response_text")
    )

    if not payment_url:
        return redirect("/orders/checkout/")

    order.transaction_id = invoice.get("token")
    order.payment_method = "paydunya"
    order.save()

    return redirect(payment_url)


@csrf_exempt
def paydunya_ipn(request):

    if request.method != "POST":
        return HttpResponse("METHOD NOT ALLOWED", status=405)

    data = request.POST

    status = data.get("data[status]")
    amount = data.get("data[invoice][total_amount]")
    received_hash = data.get("data[hash]")
    order_id = data.get("data[custom_data][order_id]")
    token = data.get("data[invoice][token]")

    if not all([status, amount, received_hash, order_id, token]):
        return HttpResponse("BAD DATA", status=400)

    # Hash conforme PayDunya
    master_key = settings.PAYDUNYA_MASTER_KEY
    local_hash = hashlib.sha512(master_key.encode()).hexdigest()

    if not hashlib.compare_digest(received_hash, local_hash):
        return HttpResponse("INVALID HASH", status=403)

    try:
        order = Order.objects.get(id=order_id)

        if order.payment_status == "paid":
            return HttpResponse("ALREADY PAID")

        if order.transaction_id != token:
            return HttpResponse("TOKEN MISMATCH", status=403)

        if float(amount) != float(order.total_amount):
            return HttpResponse("AMOUNT MISMATCH", status=403)

        if status == "completed":
            order.payment_status = "paid"
            order.save()
            send_order_confirmation(order)

        return HttpResponse("OK")

    except Order.DoesNotExist:
        return HttpResponse("ORDER NOT FOUND", status=404)



def payment_failed_page(request):
    return render(request, "payment_failed.html")
