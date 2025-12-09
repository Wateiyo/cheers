import os
import uuid
import logging
from datetime import datetime, timedelta
from square.client import Client
# Removed import from square.models as it cannot be resolved; use dicts for request payloads instead

logger = logging.getLogger(__name__)

class SquarePaymentProcessor:
    def __init__(self):
        environment = os.getenv('SQUARE_ENVIRONMENT', 'sandbox')
        access_token = os.getenv('SQUARE_ACCESS_TOKEN')
        
        if not access_token:
            raise ValueError("Square access token not found in environment variables")
            
        self.client = Client(
            access_token=access_token,
            environment=environment
        )
        
        self.payments_api = self.client.payments
        self.orders_api = self.client.orders
        self.location_id = os.getenv('SQUARE_LOCATION_ID')
        
        logger.info(f"Square Payment Processor initialized for {environment} environment")
    
    def create_payment(self, amount_cents, currency='USD', source_id=None, customer_email=None, plan_type='day'):
        """
        Create a payment using Square Payments API
        
        Args:
            amount_cents (int): Amount in cents (e.g., 399 for $3.99)
            currency (str): Currency code (default: USD)
            source_id (str): Payment source ID from Square Web Payments SDK
            customer_email (str): Customer email for receipt
            plan_type (str): 'day' or 'monthly'
        
        Returns:
            dict: Payment result with success status and details
        """
        try:
            # Generate unique idempotency key
            idempotency_key = str(uuid.uuid4())
            
            # Create payment request payload as a dictionary
            payment_request = {
                "source_id": source_id,
                "idempotency_key": idempotency_key,
                "amount_money": {
                    "amount": amount_cents,
                    "currency": currency
                },
                "location_id": self.location_id,
                "note": f"PDF Utility Suite - {plan_type.title()} Plan"
            }
            
            # If customer email provided, add receipt options
            if customer_email:
                payment_request["receipt_settings"] = {
                    "receipt_recipient_settings": {
                        "email_address": customer_email
                    }
                }
            
            # Process payment
            result = self.payments_api.create_payment(payment_request)
            
            if result.is_success():
                payment = result.body.get('payment', {})
                
                return {
                    'success': True,
                    'payment_id': payment.get('id'),
                    'status': payment.get('status'),
                    'amount': amount_cents,
                    'currency': currency,
                    'plan_type': plan_type,
                    'receipt_url': payment.get('receipt_url'),
                    'created_at': payment.get('created_at')
                }
            else:
                errors = result.errors
                logger.error(f"Square payment failed: {errors}")
                
                return {
                    'success': False,
                    'errors': [error.get('detail', 'Payment failed') for error in errors]
                }
                
        except Exception as e:
            logger.error(f"Square payment exception: {str(e)}")
            return {
                'success': False,
                'errors': [f"Payment processing error: {str(e)}"]
            }
    
    def verify_payment(self, payment_id):
        """
        Verify a payment status with Square
        
        Args:
            payment_id (str): Square payment ID
            
        Returns:
            dict: Payment verification result
        """
        try:
            result = self.payments_api.get_payment(payment_id)
            
            if result.is_success():
                payment = result.body.get('payment', {})
                
                return {
                    'success': True,
                    'status': payment.get('status'),
                    'verified': payment.get('status') == 'COMPLETED'
                }
            else:
                return {
                    'success': False,
                    'errors': result.errors
                }
                
        except Exception as e:
            logger.error(f"Payment verification error: {str(e)}")
            return {
                'success': False,
                'errors': [str(e)]
            }