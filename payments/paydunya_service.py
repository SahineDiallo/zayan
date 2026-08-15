import paydunya
from django.conf import settings
from paydunya import InvoiceItem, Store

# 🔐 Clés API
paydunya.api_keys = settings.PAYDUNYA_KEYS

# 🔎 Debug seulement en test
paydunya.debug = settings.PAYDUNYA_MODE != "live"

# 🌍 Environnement API
if settings.PAYDUNYA_MODE == "live":
    paydunya.api_base = "https://app.paydunya.com/api"
else:
    paydunya.api_base = "https://app.paydunya.com/sandbox"


def create_invoice(order):

    store = Store(name="Univers Shoes")
    invoice = paydunya.Invoice(store)

    items = []

    for item in order.items.all():
        subtotal = float(item.subtotal())

        items.append(
            InvoiceItem(
                name=item.product_name,
                quantity=item.quantity,
                unit_price=str(item.price),
                total_price=str(subtotal),
                description=item.sku
            )
        )

    invoice.add_items(items)

    # 🔥 Montant réel facturé
    invoice.total_amount = float(order.total_amount)

    invoice.add_custom_data([
        ("order_id", order.id),
        ("order_number", order.order_number),
        ("phone", order.phone),
    ])

    base_url = settings.SITE_URL.rstrip("/")

    invoice.cancel_url = f"{base_url}/payments/failed/"
    invoice.return_url = f"{base_url}/orders/confirmation/{order.id}/"
    invoice.callback_url = f"{base_url}/payments/paydunya/ipn/"

    success, response = invoice.create()

    print("PAYDUNYA SUCCESS =", success)
    print("PAYDUNYA RESPONSE =", response)

    if success:
        return response

    return None
