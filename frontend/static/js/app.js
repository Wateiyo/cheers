class PDFUtilitySuite {
    constructor() {
        // API Configuration - Update this to match your backend port
        this.apiBase = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
            ? 'http://localhost:8080/api'  // Updated to port 8080
            : 'https://your-backend-url.onrender.com/api';
        
        this.currentTool = 'merge';
        this.mergeFiles = [];
        this.compressFile = null;
        this.splitFile = null;
        this.usageTracker = new UsageTracker();
        
        this.init();
    }

    init() {
        this.setupEventListeners();
        this.setupDragAndDrop();
        this.checkApiHealth();
    }

    async checkApiHealth() {
        try {
            const response = await fetch(`${this.apiBase.replace('/api', '')}/`);
            const data = await response.json();
            console.log('Backend status:', data.status);
        } catch (error) {
            console.warn('Backend not available:', error.message);
            this.showError('Backend service is not available. Please make sure the server is running.');
        }
    }

    setupEventListeners() {
        // Tool switching
        document.querySelectorAll('.tool-card').forEach(card => {
            card.addEventListener('click', (e) => {
                this.switchTool(e.currentTarget.dataset.tool);
            });
        });

        // File inputs
        document.getElementById('merge-files').addEventListener('change', (e) => {
            this.handleMergeFiles(e.target.files);
        });

        document.getElementById('compress-file').addEventListener('change', (e) => {
            this.handleCompressFile(e.target.files[0]);
        });

        document.getElementById('split-file').addEventListener('change', (e) => {
            this.handleSplitFile(e.target.files[0]);
        });

        // Process buttons
        document.getElementById('merge-process').addEventListener('click', () => {
            this.processMerge();
        });

        document.getElementById('compress-process').addEventListener('click', () => {
            this.processCompress();
        });

        document.getElementById('split-process').addEventListener('click', () => {
            this.processSplit();
        });

        // Premium modal
        document.addEventListener('click', (e) => {
            if (e.target.classList.contains('premium-btn')) {
                e.preventDefault();
                this.showPremiumModal();
            }
        });
    }

    setupDragAndDrop() {
        const uploadAreas = document.querySelectorAll('.upload-area');
        
        uploadAreas.forEach(area => {
            area.addEventListener('dragover', (e) => {
                e.preventDefault();
                area.classList.add('dragover');
            });

            area.addEventListener('dragleave', (e) => {
                e.preventDefault();
                area.classList.remove('dragover');
            });

            area.addEventListener('drop', (e) => {
                e.preventDefault();
                area.classList.remove('dragover');
                
                const files = e.dataTransfer.files;
                const toolId = area.id.split('-')[0];
                
                if (toolId === 'merge') {
                    this.handleMergeFiles(files);
                } else if (toolId === 'compress' && files.length > 0) {
                    this.handleCompressFile(files[0]);
                } else if (toolId === 'split' && files.length > 0) {
                    this.handleSplitFile(files[0]);
                }
            });
        });
    }

    switchTool(tool) {
        // Update active tool card
        document.querySelectorAll('.tool-card').forEach(card => {
            card.classList.remove('active');
        });
        document.querySelector(`[data-tool="${tool}"]`).classList.add('active');

        // Update active tool interface
        document.querySelectorAll('.tool').forEach(toolEl => {
            toolEl.classList.remove('active');
        });
        document.getElementById(`${tool}-tool`).classList.add('active');

        this.currentTool = tool;
        
        // Clear previous selections
        this.clearToolData();
    }

    clearToolData() {
        this.mergeFiles = [];
        this.compressFile = null;
        this.splitFile = null;
        
        // Clear file lists and info
        const fileList = document.getElementById('merge-file-list');
        if (fileList) {
            fileList.innerHTML = '';
            fileList.classList.remove('show');
        }
        
        const compressInfo = document.getElementById('compress-file-info');
        if (compressInfo) {
            compressInfo.classList.remove('show');
        }
        
        const splitInfo = document.getElementById('split-file-info');
        if (splitInfo) {
            splitInfo.classList.remove('show');
        }
        
        // Reset buttons
        document.getElementById('merge-process').disabled = true;
        document.getElementById('compress-process').disabled = true;
        document.getElementById('split-process').disabled = true;
        
        // Clear file inputs
        document.getElementById('merge-files').value = '';
        document.getElementById('compress-file').value = '';
        document.getElementById('split-file').value = '';
    }

    handleMergeFiles(files) {
        if (!files || files.length === 0) return;
        
        const validFiles = Array.from(files).filter(file => {
            if (file.type !== 'application/pdf') {
                this.showError(`${file.name} is not a valid PDF file`);
                return false;
            }
            if (file.size > 100 * 1024 * 1024) { // 100MB limit
                this.showError(`${file.name} is too large (max 100MB)`);
                return false;
            }
            return true;
        });

        if (validFiles.length === 0) return;
        
        this.mergeFiles = validFiles;
        this.displayMergeFiles();
        
        const processBtn = document.getElementById('merge-process');
        processBtn.disabled = this.mergeFiles.length < 2;
    }

    displayMergeFiles() {
        const fileList = document.getElementById('merge-file-list');
        fileList.innerHTML = '';
        
        this.mergeFiles.forEach((file, index) => {
            const fileItem = document.createElement('div');
            fileItem.className = 'file-item';
            fileItem.innerHTML = `
                <span class="file-name">${file.name}</span>
                <span class="file-size">${this.formatFileSize(file.size)}</span>
                <button class="remove-file" onclick="pdfSuite.removeMergeFile(${index})">Remove</button>
            `;
            fileList.appendChild(fileItem);
        });
        
        fileList.classList.add('show');
    }

    removeMergeFile(index) {
        this.mergeFiles.splice(index, 1);
        this.displayMergeFiles();
        
        const processBtn = document.getElementById('merge-process');
        processBtn.disabled = this.mergeFiles.length < 2;
        
        if (this.mergeFiles.length === 0) {
            document.getElementById('merge-file-list').classList.remove('show');
        }
    }

    handleCompressFile(file) {
        if (!this.validateFile(file)) return;
        
        this.compressFile = file;
        this.displayCompressFileInfo(file);
        document.getElementById('compress-process').disabled = false;
    }

    handleSplitFile(file) {
        if (!this.validateFile(file)) return;
        
        this.splitFile = file;
        this.displaySplitFileInfo(file);
        document.getElementById('split-process').disabled = false;
    }

    validateFile(file) {
        if (!file) {
            this.showError('No file selected');
            return false;
        }
        
        if (file.type !== 'application/pdf') {
            this.showError('Please select a valid PDF file');
            return false;
        }
        
        if (file.size > 100 * 1024 * 1024) { // 100MB limit
            this.showError('File size too large. Maximum size is 100MB');
            return false;
        }
        
        return true;
    }

    displayCompressFileInfo(file) {
        const fileInfo = document.getElementById('compress-file-info');
        fileInfo.innerHTML = `
            <div class="file-info-item">
                <span>File Name:</span>
                <span>${file.name}</span>
            </div>
            <div class="file-info-item">
                <span>File Size:</span>
                <span>${this.formatFileSize(file.size)}</span>
            </div>
            <div class="file-info-item">
                <span>Type:</span>
                <span>PDF Document</span>
            </div>
        `;
        fileInfo.classList.add('show');
    }

    displaySplitFileInfo(file) {
        const fileInfo = document.getElementById('split-file-info');
        fileInfo.innerHTML = `
            <div class="file-info-item">
                <span>File Name:</span>
                <span>${file.name}</span>
            </div>
            <div class="file-info-item">
                <span>File Size:</span>
                <span>${this.formatFileSize(file.size)}</span>
            </div>
        `;
        fileInfo.classList.add('show');
    }

    formatFileSize(bytes) {
        if (bytes === 0) return '0 Bytes';
        const k = 1024;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    }

    async processMerge() {
        if (!this.mergeFiles || this.mergeFiles.length < 2) {
            this.showError('Please select at least 2 PDF files to merge');
            return;
        }

        // Check usage limits
        if (!this.usageTracker.canUseService()) {
            this.showPremiumModal();
            return;
        }

        this.showProgress('Merging PDFs...');

        const formData = new FormData();
        this.mergeFiles.forEach(file => {
            formData.append('files', file);
        });

        try {
            const response = await fetch(`${this.apiBase}/merge-pdf`, {
                method: 'POST',
                body: formData
            });

            if (response.ok) {
                const blob = await response.blob();
                this.downloadFile(blob, 'merged_document.pdf');
                this.usageTracker.incrementUsage();
                this.showSuccess('PDFs merged successfully!');
            } else {
                const error = await response.json();
                throw new Error(error.error || 'Failed to merge PDFs');
            }
        } catch (error) {
            console.error('Merge error:', error);
            this.showError('Error merging PDFs: ' + error.message);
        } finally {
            this.hideProgress();
        }
    }

    async processCompress() {
        if (!this.compressFile) {
            this.showError('Please select a PDF file to compress');
            return;
        }

        // Check usage limits
        if (!this.usageTracker.canUseService()) {
            this.showPremiumModal();
            return;
        }

        this.showProgress('Compressing PDF...');

        const formData = new FormData();
        formData.append('file', this.compressFile);
        formData.append('quality', document.getElementById('quality').value);

        try {
            const response = await fetch(`${this.apiBase}/compress-pdf`, {
                method: 'POST',
                body: formData
            });

            if (response.ok) {
                const blob = await response.blob();
                this.downloadFile(blob, 'compressed_document.pdf');
                this.usageTracker.incrementUsage();
                this.showSuccess('PDF compressed successfully!');
            } else {
                const error = await response.json();
                throw new Error(error.error || 'Failed to compress PDF');
            }
        } catch (error) {
            console.error('Compress error:', error);
            this.showError('Error compressing PDF: ' + error.message);
        } finally {
            this.hideProgress();
        }
    }

    async processSplit() {
        if (!this.splitFile) {
            this.showError('Please select a PDF file to split');
            return;
        }

        const pageRange = document.getElementById('page-range').value.trim();
        if (!pageRange) {
            this.showError('Please enter a page range');
            return;
        }

        // Check usage limits
        if (!this.usageTracker.canUseService()) {
            this.showPremiumModal();
            return;
        }

        this.showProgress('Splitting PDF...');

        const formData = new FormData();
        formData.append('file', this.splitFile);
        formData.append('pages', pageRange);

        try {
            const response = await fetch(`${this.apiBase}/split-pdf`, {
                method: 'POST',
                body: formData
            });

            if (response.ok) {
                const blob = await response.blob();
                this.downloadFile(blob, 'split_document.pdf');
                this.usageTracker.incrementUsage();
                this.showSuccess('PDF split successfully!');
            } else {
                const error = await response.json();
                throw new Error(error.error || 'Failed to split PDF');
            }
        } catch (error) {
            console.error('Split error:', error);
            this.showError('Error splitting PDF: ' + error.message);
        } finally {
            this.hideProgress();
        }
    }

    showProgress(message) {
        const container = document.getElementById('progress-container');
        const text = document.getElementById('progress-text');
        const fill = document.getElementById('progress-fill');
        
        text.textContent = message;
        fill.style.width = '0%';
        container.classList.remove('hidden');
        
        // Animate progress
        setTimeout(() => {
            fill.style.width = '70%';
        }, 100);
    }

    hideProgress() {
        const container = document.getElementById('progress-container');
        const fill = document.getElementById('progress-fill');
        
        fill.style.width = '100%';
        setTimeout(() => {
            container.classList.add('hidden');
            fill.style.width = '0%';
        }, 1000);
    }

    downloadFile(blob, filename) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }

    showError(message) {
        // Create error notification
        const errorDiv = document.createElement('div');
        errorDiv.className = 'error-notification';
        errorDiv.innerHTML = `
            <div class="notification-content error">
                <span class="notification-icon">❌</span>
                <span class="notification-message">${message}</span>
                <button class="notification-close" onclick="this.parentElement.parentElement.remove()">×</button>
            </div>
        `;
        
        document.body.appendChild(errorDiv);
        
        // Auto remove after 5 seconds
        setTimeout(() => {
            if (errorDiv.parentNode) {
                errorDiv.parentNode.removeChild(errorDiv);
            }
        }, 5000);
    }

    showSuccess(message) {
        // Create success notification
        const successDiv = document.createElement('div');
        successDiv.className = 'success-notification';
        successDiv.innerHTML = `
            <div class="notification-content success">
                <span class="notification-icon">✅</span>
                <span class="notification-message">${message}</span>
                <button class="notification-close" onclick="this.parentElement.parentElement.remove()">×</button>
            </div>
        `;
        
        document.body.appendChild(successDiv);
        
        // Auto remove after 3 seconds
        setTimeout(() => {
            if (successDiv.parentNode) {
                successDiv.parentNode.removeChild(successDiv);
            }
        }, 3000);
    }

    showPremiumModal() {
        const modal = document.getElementById('premium-modal');
        modal.classList.remove('hidden');
    }

    hidePremiumModal() {
        const modal = document.getElementById('premium-modal');
        modal.classList.add('hidden');
    }
}

// Global functions
function closePremiumModal() {
    document.getElementById('premium-modal').classList.add('hidden');
}

// Initialize the application when DOM is loaded
let pdfSuite;
document.addEventListener('DOMContentLoaded', () => {
    pdfSuite = new PDFUtilitySuite();
});

// Add notification styles
const notificationStyles = `
<style>
.error-notification, .success-notification {
    position: fixed;
    top: 20px;
    right: 20px;
    z-index: 3000;
    animation: slideInRight 0.3s ease-out;
}

.notification-content {
    background: white;
    padding: 1rem 1.5rem;
    border-radius: 8px;
    box-shadow: 0 10px 25px rgba(0,0,0,0.2);
    display: flex;
    align-items: center;
    gap: 0.5rem;
    min-width: 300px;
    border-left: 4px solid;
}

.notification-content.error {
    border-left-color: #e74c3c;
}

.notification-content.success {
    border-left-color: #27ae60;
}

.notification-icon {
    font-size: 1.2rem;
}

.notification-message {
    flex: 1;
    font-weight: 500;
}

.notification-close {
    background: none;
    border: none;
    font-size: 1.5rem;
    cursor: pointer;
    padding: 0;
    width: 24px;
    height: 24px;
    display: flex;
    align-items: center;
    justify-content: center;
    color: #999;
}

.notification-close:hover {
    color: #333;
}

@keyframes slideInRight {
    from {
        transform: translateX(100%);
        opacity: 0;
    }
    to {
        transform: translateX(0);
        opacity: 1;
    }
}
</style>
`;

document.head.insertAdjacentHTML('beforeend', notificationStyles);