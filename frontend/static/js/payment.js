class PaymentProcessor {
    constructor() {
        this.square = null;
        this.card = null;
        this.selectedPlan = null;
        this.apiBase = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
            ? 'http://localhost:8080/api'
            : 'https://your-backend-url.onrender.com/api';
        this.initSquare();
    }

    async initSquare() {
        if (typeof Square === 'undefined') {
            console.warn('Square Web Payments SDK not loaded');
            return;
        }

        try {
            // Replace with your actual Square application ID and location ID
            const applicationId = 'sandbox-sq0idb-YOUR-APP-ID'; // Update this
            const locationId = 'YOUR-LOCATION-ID'; // Update this
            
            this.square = Square.payments(applicationId, locationId);
        } catch (error) {
            console.error('Failed to initialize Square:', error);
        }
    }

    async initCard() {
        if (!this.square) {
            throw new Error('Square not initialized');
        }

        try {
            this.card = await this.square.card();
            await this.card.attach('#card-container');
            return true;
        } catch (error) {
            console.error('Failed to initialize card:', error);
            return false;
        }
    }

    async processPayment(planType, email) {
        if (!this.card) {
            throw new Error('Payment card not initialized');
        }

        try {
            const result = await this.card.tokenize();
            
            if (result.status === 'OK') {
                const paymentData = {
                    source_id: result.token,
                    plan_type: planType,
                    email: email
                };

                const response = await fetch(`${this.apiBase}/create-payment`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify(paymentData)
                });

                const paymentResult = await response.json();
                return paymentResult;
            } else {
                throw new Error(result.errors.map(e => e.message).join(', '));
            }
        } catch (error) {
            console.error('Payment processing failed:', error);
            throw error;
        }
    }
}

// Global payment processor instance
let paymentProcessor;
let selectedPlan = null;

async function selectPlan(planType) {
    selectedPlan = planType;
    
    // Show payment form
    document.getElementById('payment-form').classList.remove('hidden');
    
    // Initialize Square card if not already done
    if (!paymentProcessor) {
        paymentProcessor = new PaymentProcessor();
    }
    
    await paymentProcessor.initCard();
    
    // Update pay button
    const planNames = { day: '24-Hour Pass', monthly: 'Monthly Pro' };
    const prices = { day: '$3.99', monthly: '$9.99' };
    
    document.getElementById('pay-button').textContent = 
        `Pay ${prices[planType]} for ${planNames[planType]}`;
}

function closePremiumModal() {
    document.getElementById('premium-modal').classList.add('hidden');
    document.getElementById('payment-form').classList.add('hidden');
    selectedPlan = null;
}

// Initialize payment system when DOM loads
document.addEventListener('DOMContentLoaded', () => {
    const payButton = document.getElementById('pay-button');
    if (payButton) {
        payButton.addEventListener('click', async () => {
            if (!selectedPlan) {
                alert('Please select a plan first');
                return;
            }

            const email = document.getElementById('customer-email').value.trim();
            if (!email) {
                alert('Please enter your email address');
                return;
            }

            try {
                payButton.disabled = true;
                payButton.textContent = 'Processing...';

                if (!paymentProcessor) {
                    paymentProcessor = new PaymentProcessor();
                }

                const result = await paymentProcessor.processPayment(selectedPlan, email);
                
                if (result.success) {
                    // Store premium access
                    window.pdfSuite?.usageTracker?.grantPremiumAccess(selectedPlan);
                    closePremiumModal();
                    window.pdfSuite?.showSuccess('Payment successful! You now have premium access.');
                    
                    // Refresh usage display
                    window.pdfSuite?.usageTracker?.updateUsageDisplay();
                } else {
                    throw new Error(result.errors?.join(', ') || 'Payment failed');
                }
            } catch (error) {
                window.pdfSuite?.showError('Payment failed: ' + error.message);
            } finally {
                payButton.disabled = false;
                const planNames = { day: '24-Hour Pass', monthly: 'Monthly Pro' };
                const prices = { day: '$3.99', monthly: '$9.99' };
                payButton.textContent = `Pay ${prices[selectedPlan]} for ${planNames[selectedPlan]}`;
            }
        });
    }
});