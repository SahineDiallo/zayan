
from twilio.rest import Client
from django.conf import settings
import logging

logger = logging.getLogger(__name__)

class WhatsAppNotificationService:
    """
    Service to send WhatsApp notifications via Twilio.
    """
    
    def __init__(self):
        self.client = None
        try:
            account_sid = settings.TWILIO_ACCOUNT_SID
            auth_token = settings.TWILIO_AUTH_TOKEN
            self.from_whatsapp = settings.TWILIO_WHATSAPP_FROM  # e.g., 'whatsapp:+14155238886'
            self.to_whatsapp = settings.OWNER_WHATSAPP_NUMBER    # e.g., 'whatsapp:+221771234567'
            
            if account_sid and auth_token:
                self.client = Client(account_sid, auth_token)
            else:
                logger.warning("Twilio credentials not configured")
        except Exception as e:
            logger.error(f"Failed to initialize Twilio client: {e}")
    
    def send_new_order_notification(self, order):
        """
        Send WhatsApp notification to owner about new order.
        
        Args:
            order: Order instance
        """
        if not self.client:
            logger.warning("Twilio client not initialized, skipping WhatsApp notification")
            return False
        
        try:
            # Format order message
            message = self._format_order_message(order)
            # Send WhatsApp message
            message_instance = self.client.messages.create(
                from_=f"whatsapp:{self.from_whatsapp}",
                to=f"whatsapp:{self.to_whatsapp}",
                body=message
            )
            
            logger.info(f"WhatsApp notification sent for order {order.order_number}: {message_instance.sid}")
            return True
            
        except Exception as e:
            logger.error(f"Failed to send WhatsApp notification for order {order.order_number}: {e}")
            return False
    
    def _format_order_message(self, order):
        """
        Format order details into a WhatsApp message.
        
        Args:
            order: Order instance
            
        Returns:
            Formatted message string
        """
        items_list = []
        for item in order.items.all():
            variant_info = f" ({item.variant_details})" if item.variant_details else ""
            items_list.append(
                f"  • {item.product_name}{variant_info}\n"
                f"    Qté: {item.quantity} × {item.unit_price:,.0f} FCFA"
            )
        
        items_text = "\n".join(items_list)
        
        payment_method_text = {
            'CASH': '💵 Paiement à la livraison',
            'ORANGE_MONEY': '📱 Orange Money',
            'WAVE': '📱 Wave',
            'MOBILE': '📱 Mobile Money',
            'CARD': '💳 Carte bancaire',
        }.get(order.payment_method, order.payment_method)
        
        message = f"""🎉 *NOUVELLE COMMANDE*

            📦 Commande: #{order.order_number}

            👤 *Client*
            {order.customer_name}
            📞 {order.customer_phone}

            🛍️ *Articles*
            {items_text}

            💰 *Montant*
            Sous-total: {order.subtotal:,.0f} FCFA
            Livraison: {order.shipping_cost:,.0f} FCFA
            *Total: {order.total:,.0f} FCFA*

            💳 *Paiement*
            {payment_method_text}

            📍 *Livraison*
            {order.shipping_address}
            {order.shipping_city}

            ---
            Connectez-vous à l'admin pour traiter cette commande.
            """
        return message


# Global instance
whatsapp_service = WhatsAppNotificationService()