class UsageTracker {
    constructor() {
        this.dailyLimit = 2; // Free tier limit
        this.currentUsage = 0;
        this.initTracking();
    }
    
    initTracking() {
        const today = new Date().toDateString();
        
        // Check if we're in an environment that supports localStorage
        if (typeof(Storage) !== "undefined" && window.localStorage) {
            const stored = localStorage.getItem('pdfUsage');
            
            if (stored) {
                try {
                    const usage = JSON.parse(stored);
                    if (usage.date !== today) {
                        // Reset daily usage for new day
                        this.resetUsage();
                    } else {
                        this.currentUsage = usage.count || 0;
                    }
                } catch (e) {
                    // Invalid stored data, reset
                    this.resetUsage();
                }
            } else {
                this.resetUsage();
            }
        } else {
            // Fallback for environments without localStorage
            this.currentUsage = 0;
            console.warn('localStorage not available, usage tracking limited to current session');
        }
        
        this.updateUsageDisplay();
    }
    
    resetUsage() {
        this.currentUsage = 0;
        this.saveUsage();
    }
    
    saveUsage() {
        if (typeof(Storage) !== "undefined" && window.localStorage) {
            const usage = {
                date: new Date().toDateString(),
                count: this.currentUsage,
                timestamp: Date.now()
            };
            try {
                localStorage.setItem('pdfUsage', JSON.stringify(usage));
            } catch (e) {
                console.warn('Unable to save usage data:', e);
            }
        }
    }
    
    canUseService() {
        // Check premium access first
        if (this.hasPremiumAccess()) {
            return true;
        }
        
        return this.currentUsage < this.dailyLimit;
    }
    
    incrementUsage() {
        // Don't increment if user has premium access
        if (this.hasPremiumAccess()) {
            return;
        }
        
        this.currentUsage++;
        this.saveUsage();
        this.updateUsageDisplay();
        
        // Show usage warning when approaching limit
        if (this.currentUsage === this.dailyLimit - 1) {
            this.showUsageWarning();
        }
        
        // Show premium modal when limit reached
        if (this.currentUsage >= this.dailyLimit) {
            this.showPremiumModal();
        }
    }
    
    getRemainingUsage() {
        if (this.hasPremiumAccess()) {
            return '∞';
        }
        return Math.max(0, this.dailyLimit - this.currentUsage);
    }
    
    getUsagePercentage() {
        if (this.hasPremiumAccess()) {
            return 0;
        }
        return (this.currentUsage / this.dailyLimit) * 100;
    }
    
    updateUsageDisplay() {
        // Add usage indicator to the page
        this.addUsageIndicator();
        
        // Update any existing usage displays
        this.updateProcessButtons();
    }
    
    addUsageIndicator() {
        // Remove existing indicator
        const existing = document.getElementById('usage-indicator');
        if (existing) {
            existing.remove();
        }
        
        // Create usage indicator
        const indicator = document.createElement('div');
        indicator.id = 'usage-indicator';
        indicator.className = 'usage-indicator';
        
        const remaining = this.getRemainingUsage();
        const percentage = this.getUsagePercentage();
        const isPremium = this.hasPremiumAccess();
        
        let statusClass = 'good';
        let statusText = '';
        
        if (isPremium) {
            statusClass = 'premium';
            const premiumInfo = this.getPremiumInfo();
            statusText = `Premium Active - ${premiumInfo.plan === 'day' ? '24-Hour' : 'Monthly'} Plan`;
        } else if (percentage >= 100) {
            statusClass = 'exceeded';
            statusText = 'Daily limit reached - Upgrade for unlimited access';
        } else if (percentage >= 50) {
            statusClass = 'warning';
            statusText = `${remaining} free operations left today`;
        } else {
            statusText = `${remaining} free operations remaining today`;
        }
        
        indicator.innerHTML = `
            <div class="usage-content">
                <div class="usage-text ${statusClass}">${statusText}</div>
                ${!isPremium ? `<div class="usage-bar">
                    <div class="usage-progress" style="width: ${Math.min(percentage, 100)}%"></div>
                </div>` : ''}
                ${percentage >= 100 && !isPremium ? `
                    <button class="upgrade-btn" onclick="window.usageTracker.showPremiumModal()">
                        Upgrade Now
                    </button>
                ` : ''}
            </div>
        `;
        
        // Add to header or appropriate location
        const navbar = document.querySelector('.navbar .nav-container');
        if (navbar) {
            navbar.appendChild(indicator);
        }
    }
    
    updateProcessButtons() {
        const buttons = document.querySelectorAll('.process-btn');
        const canUse = this.canUseService();
        
        buttons.forEach(button => {
            if (!canUse) {
                button.disabled = true;
                button.textContent = 'Daily Limit Reached - Upgrade to Continue';
                button.classList.add('limit-reached');
            } else if (button.disabled && button.classList.contains('limit-reached')) {
                button.disabled = false;
                button.classList.remove('limit-reached');
                // Restore original button text based on tool type
                this.restoreButtonText(button);
            }
        });
    }
    
    restoreButtonText(button) {
        const toolMap = {
            'merge-process': 'Merge PDFs Instantly',
            'compress-process': 'Compress PDF',
            'split-process': 'Split PDF Instantly',
            'edit-process': 'Apply Edits',
            'repair-process': 'Repair PDF'
        };
        
        if (toolMap[button.id]) {
            button.textContent = toolMap[button.id];
        }
    }
    
    showUsageWarning() {
        // Create a subtle warning notification
        const warning = document.createElement('div');
        warning.className = 'usage-warning';
        warning.innerHTML = `
            <div class="warning-content">
                <span class="warning-icon">⚠️</span>
                <span class="warning-text">1 free operation remaining today</span>
                <button class="warning-upgrade" onclick="window.usageTracker.showPremiumModal()">
                    Upgrade
                </button>
                <button class="warning-close" onclick="this.parentElement.parentElement.remove()">
                    ×
                </button>
            </div>
        `;
        
        document.body.appendChild(warning);
        
        // Auto-remove after 5 seconds
        setTimeout(() => {
            if (warning.parentElement) {
                warning.remove();
            }
        }, 5000);
    }
    
    showPremiumModal() {
        const modal = document.getElementById('premium-modal');
        if (modal) {
            modal.classList.remove('hidden');
            document.body.style.overflow = 'hidden';
        }
    }
    
    hasPremiumAccess() {
        const premiumInfo = this.getPremiumInfo();
        if (!premiumInfo) return false;
        
        const now = Date.now();
        return now < premiumInfo.expiresAt;
    }
    
    getPremiumInfo() {
        if (typeof(Storage) !== "undefined" && window.localStorage) {
            try {
                const stored = localStorage.getItem('pdfPremium');
                if (stored) {
                    const premium = JSON.parse(stored);
                    // Validate premium info structure
                    if (premium.expiresAt && premium.plan && premium.purchaseDate) {
                        return premium;
                    }
                }
            } catch (e) {
                console.warn('Error reading premium info:', e);
            }
        }
        return null;
    }
    
    setPremiumAccess(plan, duration = null) {
        const now = Date.now();
        let expiresAt;
        
        if (plan === 'day') {
            // 24 hour pass
            expiresAt = now + (24 * 60 * 60 * 1000);
        } else if (plan === 'monthly') {
            // Monthly subscription - 30 days
            expiresAt = now + (30 * 24 * 60 * 60 * 1000);
        } else if (duration) {
            // Custom duration in milliseconds
            expiresAt = now + duration;
        } else {
            throw new Error('Invalid premium plan or duration');
        }
        
        const premiumInfo = {
            plan: plan,
            purchaseDate: now,
            expiresAt: expiresAt,
            active: true
        };
        
        if (typeof(Storage) !== "undefined" && window.localStorage) {
            try {
                localStorage.setItem('pdfPremium', JSON.stringify(premiumInfo));
            } catch (e) {
                console.warn('Unable to save premium info:', e);
            }
        }
        
        this.updateUsageDisplay();
        return premiumInfo;
    }
    
    clearPremiumAccess() {
        if (typeof(Storage) !== "undefined" && window.localStorage) {
            localStorage.removeItem('pdfPremium');
        }
        this.updateUsageDisplay();
    }
    
    getTimeUntilReset() {
        const now = new Date();
        const tomorrow = new Date(now);
        tomorrow.setDate(tomorrow.getDate() + 1);
        tomorrow.setHours(0, 0, 0, 0);
        
        const timeUntilReset = tomorrow - now;
        const hours = Math.floor(timeUntilReset / (1000 * 60 * 60));
        const minutes = Math.floor((timeUntilReset % (1000 * 60 * 60)) / (1000 * 60));
        
        return `${hours}h ${minutes}m`;
    }
    
    // Method to check if operation should be allowed
    checkUsageBeforeOperation(operationType = 'unknown') {
        if (!this.canUseService()) {
            this.showPremiumModal();
            return false;
        }
        return true;
    }
    
    // Method to be called after successful operation
    recordUsage(operationType = 'unknown') {
        console.log(`PDF operation completed: ${operationType}`);
        this.incrementUsage();
    }
    
    // Get usage statistics
    getUsageStats() {
        return {
            current: this.currentUsage,
            limit: this.dailyLimit,
            remaining: this.getRemainingUsage(),
            percentage: this.getUsagePercentage(),
            isPremium: this.hasPremiumAccess(),
            timeUntilReset: this.getTimeUntilReset(),
            premiumInfo: this.getPremiumInfo()
        };
    }
    
    // Debug method to reset usage (for testing)
    debugResetUsage() {
        if (typeof(Storage) !== "undefined" && window.localStorage) {
            localStorage.removeItem('pdfUsage');
            localStorage.removeItem('pdfPremium');
        }
        this.currentUsage = 0;
        this.updateUsageDisplay();
        console.log('Usage reset for debugging');
    }
}

// Initialize usage tracker when page loads
document.addEventListener('DOMContentLoaded', function() {
    window.usageTracker = new UsageTracker();
    
    // Add CSS styles for usage indicators
    const style = document.createElement('style');
    style.textContent = `
        .usage-indicator {
            position: fixed;
            top: 80px;
            right: 20px;
            background: white;
            border-radius: 8px;
            box-shadow: 0 2px 10px rgba(0,0,0,0.1);
            padding: 12px 16px;
            z-index: 1000;
            max-width: 300px;
            border-left: 4px solid var(--primary-color);
        }
        
        .usage-content {
            display: flex;
            flex-direction: column;
            gap: 8px;
        }
        
        .usage-text {
            font-size: 14px;
            font-weight: 500;
        }
        
        .usage-text.good {
            color: #10b981;
        }
        
        .usage-text.warning {
            color: #f59e0b;
        }
        
        .usage-text.exceeded {
            color: #ef4444;
        }
        
        .usage-text.premium {
            color: #8b5cf6;
        }
        
        .usage-bar {
            height: 4px;
            background: #e5e7eb;
            border-radius: 2px;
            overflow: hidden;
        }
        
        .usage-progress {
            height: 100%;
            background: linear-gradient(90deg, #10b981, #f59e0b, #ef4444);
            border-radius: 2px;
            transition: width 0.3s ease;
        }
        
        .upgrade-btn {
            background: var(--primary-color);
            color: white;
            border: none;
            padding: 6px 12px;
            border-radius: 4px;
            font-size: 12px;
            cursor: pointer;
            transition: background-color 0.2s;
        }
        
        .upgrade-btn:hover {
            background: var(--primary-hover);
        }
        
        .process-btn.limit-reached {
            background: #9ca3af;
            cursor: not-allowed;
        }
        
        .usage-warning {
            position: fixed;
            top: 20px;
            right: 20px;
            background: #fef3c7;
            border: 1px solid #f59e0b;
            border-radius: 6px;
            padding: 12px;
            z-index: 1001;
            animation: slideInRight 0.3s ease;
        }
        
        @keyframes slideInRight {
            from { transform: translateX(100%); opacity: 0; }
            to { transform: translateX(0); opacity: 1; }
        }
        
        .warning-content {
            display: flex;
            align-items: center;
            gap: 8px;
            font-size: 14px;
        }
        
        .warning-upgrade {
            background: #f59e0b;
            color: white;
            border: none;
            padding: 4px 8px;
            border-radius: 3px;
            font-size: 12px;
            cursor: pointer;
        }
        
        .warning-close {
            background: none;
            border: none;
            font-size: 18px;
            cursor: pointer;
            color: #6b7280;
        }
        
        @media (max-width: 768px) {
            .usage-indicator {
                position: relative;
                top: auto;
                right: auto;
                margin: 10px;
                max-width: none;
            }
        }
    `;
    document.head.appendChild(style);
});

// Global function to close premium modal (referenced in HTML)
function closePremiumModal() {
    const modal = document.getElementById('premium-modal');
    if (modal) {
        modal.classList.add('hidden');
        document.body.style.overflow = 'auto';
    }
}