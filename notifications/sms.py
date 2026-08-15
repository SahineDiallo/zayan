def send_sms(phone, message):
    print("SMS envoyé à", phone)
    print("Message:", message)


def send_order_confirmation(order):
    message = f"""
Bonjour {order.full_name},

Votre commande {order.order_number} a été reçue avec succès.

Montant: {order.total} FCFA
Statut: {order.status_label()}

Merci pour votre confiance.
Univers Shoes
"""

    send_sms(order.phone, message)


