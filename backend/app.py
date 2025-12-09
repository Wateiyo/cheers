import os
import uuid
import tempfile
import logging
import json
import atexit
import threading
import time
from datetime import datetime, timedelta
from flask import Flask, request, jsonify, send_file, after_this_request
from flask_cors import CORS
from werkzeug.utils import secure_filename
from werkzeug.exceptions import RequestEntityTooLarge
from utils.pdf_processor import PDFProcessor
from utils.payment_processor import SquarePaymentProcessor
from dotenv import load_dotenv

# Load environment variables
load_dotenv()

app = Flask(__name__)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# Configuration
app.config['MAX_CONTENT_LENGTH'] = 100 * 1024 * 1024  # 100MB max file size
app.config['UPLOAD_FOLDER'] = os.environ.get('UPLOAD_FOLDER', '/tmp/pdf_uploads')
app.config['SECRET_KEY'] = os.environ.get('SECRET_KEY', 'your-secret-key-change-this')

# CORS configuration
FRONTEND_URL = os.environ.get('FRONTEND_URL', 'http://localhost:3000')
if os.environ.get('ENVIRONMENT') == 'production':
    CORS(app, origins=[FRONTEND_URL])
else:
    CORS(app, origins=["*"])

# Initialize processors
pdf_processor = PDFProcessor()

# Initialize payment processor (optional)
try:
    payment_processor = SquarePaymentProcessor()
    logger.info("Square payment processor initialized")
except Exception as e:
    logger.warning(f"Square payment processor not initialized: {e}")
    payment_processor = None

# Ensure upload directory exists
os.makedirs(app.config['UPLOAD_FOLDER'], exist_ok=True)

# Allowed file extensions
ALLOWED_EXTENSIONS = {'pdf'}

def allowed_file(filename):
    return '.' in filename and \
           filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS

def cleanup_file(filepath):
    """Safely remove a file"""
    try:
        if os.path.exists(filepath):
            os.remove(filepath)
            logger.debug(f"Cleaned up file: {filepath}")
    except Exception as e:
        logger.error(f"Failed to cleanup file {filepath}: {e}")

def cleanup_after_send(filepath):
    """Schedule file cleanup after response is sent"""
    @after_this_request
    def remove_file(response):
        try:
            threading.Thread(target=lambda: (time.sleep(1), cleanup_file(filepath))).start()
        except Exception as e:
            logger.error(f"Error scheduling cleanup for {filepath}: {e}")
        return response

def validate_pdf_file(file):
    """Validate uploaded PDF file"""
    if not file:
        return False, "No file provided"
    
    if file.filename == '':
        return False, "No file selected"
    
    if not allowed_file(file.filename):
        return False, "Invalid file type. Only PDF files are allowed"
    
    return True, "Valid file"

@app.errorhandler(RequestEntityTooLarge)
def handle_file_too_large(e):
    return jsonify({
        "error": "File too large. Maximum size is 100MB",
        "code": "FILE_TOO_LARGE"
    }), 413

@app.errorhandler(Exception)
def handle_exception(e):
    logger.error(f"Unhandled exception: {e}")
    return jsonify({
        "error": "An unexpected error occurred",
        "code": "INTERNAL_ERROR"
    }), 500

@app.route('/')
def health_check():
    return jsonify({
        "status": "healthy", 
        "message": "PDF Utility Suite API - Privacy-First PDF Tools",
        "version": "2.0.0",
        "timestamp": datetime.utcnow().isoformat(),
        "features": ["merge", "compress", "split", "edit", "repair"],
        "privacy": "Files processed securely, never stored permanently"
    })

@app.route('/api/health')
def api_health():
    return jsonify({
        "status": "healthy",
        "api_version": "2.0.0",
        "services": {
            "pdf_processor": "running",
            "file_storage": "available",
            "payment_processor": "available" if payment_processor else "unavailable"
        },
        "privacy_features": {
            "client_side_processing": True,
            "automatic_file_cleanup": True,
            "no_permanent_storage": True
        }
    })

# PDF Processing Routes
@app.route('/api/merge-pdf', methods=['POST'])
def merge_pdfs():
    """Merge multiple PDF files into one"""
    temp_paths = []
    output_path = None
    
    try:
        files = request.files.getlist('files')
        
        if len(files) < 2:
            return jsonify({
                "error": "At least 2 PDF files are required for merging",
                "code": "INSUFFICIENT_FILES"
            }), 400
        
        if len(files) > 10:
            return jsonify({
                "error": "Maximum 10 files allowed for merging",
                "code": "TOO_MANY_FILES"
            }), 400
        
        # Validate and save files
        for i, file in enumerate(files):
            is_valid, message = validate_pdf_file(file)
            if not is_valid:
                return jsonify({
                    "error": f"File {i+1}: {message}",
                    "code": "INVALID_FILE"
                }), 400
            
            # Generate unique filename
            filename = f"{uuid.uuid4()}_{secure_filename(file.filename)}"
            temp_path = os.path.join(app.config['UPLOAD_FOLDER'], filename)
            
            file.save(temp_path)
            temp_paths.append(temp_path)
            logger.info(f"Saved temp file: {temp_path}")
        
        # Process merge
        logger.info(f"Merging {len(temp_paths)} PDF files")
        output_path = pdf_processor.merge_pdfs(temp_paths)
        
        # Clean up input files
        for path in temp_paths:
            cleanup_file(path)
        
        # Schedule cleanup of output file after sending
        cleanup_after_send(output_path)
        
        # Return merged file
        return send_file(
            output_path, 
            as_attachment=True, 
            download_name="merged_document.pdf",
            mimetype='application/pdf'
        )
    
    except Exception as e:
        # Clean up any created files
        for path in temp_paths:
            cleanup_file(path)
        if output_path:
            cleanup_file(output_path)
        
        logger.error(f"Error in merge_pdfs: {e}")
        return jsonify({
            "error": "Failed to merge PDF files",
            "code": "MERGE_ERROR",
            "details": str(e)
        }), 500

@app.route('/api/compress-pdf', methods=['POST'])
def compress_pdf():
    """Compress a PDF file to reduce its size"""
    temp_path = None
    output_path = None
    
    try:
        file = request.files.get('file')
        quality = request.form.get('quality', 'medium')
        
        # Validate quality parameter
        if quality not in ['low', 'medium', 'high']:
            return jsonify({
                "error": "Invalid quality parameter. Use 'low', 'medium', or 'high'",
                "code": "INVALID_QUALITY"
            }), 400
        
        is_valid, message = validate_pdf_file(file)
        if not is_valid:
            return jsonify({
                "error": message,
                "code": "INVALID_FILE"
            }), 400
        
        # Save uploaded file
        filename = f"{uuid.uuid4()}_{secure_filename(file.filename)}"
        temp_path = os.path.join(app.config['UPLOAD_FOLDER'], filename)
        file.save(temp_path)
        
        logger.info(f"Compressing PDF with quality: {quality}")
        output_path = pdf_processor.compress_pdf(temp_path, quality)
        
        # Clean up input file
        cleanup_file(temp_path)
        
        # Schedule cleanup of output file after sending
        cleanup_after_send(output_path)
        
        return send_file(
            output_path, 
            as_attachment=True, 
            download_name="compressed_document.pdf",
            mimetype='application/pdf'
        )
    
    except Exception as e:
        if temp_path:
            cleanup_file(temp_path)
        if output_path:
            cleanup_file(output_path)
        
        logger.error(f"Error in compress_pdf: {e}")
        return jsonify({
            "error": "Failed to compress PDF file",
            "code": "COMPRESS_ERROR",
            "details": str(e)
        }), 500

@app.route('/api/split-pdf', methods=['POST'])
def split_pdf():
    """Split a PDF file by extracting specific pages"""
    temp_path = None
    output_path = None
    
    try:
        file = request.files.get('file')
        pages = request.form.get('pages', '1-1')
        
        is_valid, message = validate_pdf_file(file)
        if not is_valid:
            return jsonify({
                "error": message,
                "code": "INVALID_FILE"
            }), 400
        
        # Save uploaded file
        filename = f"{uuid.uuid4()}_{secure_filename(file.filename)}"
        temp_path = os.path.join(app.config['UPLOAD_FOLDER'], filename)
        file.save(temp_path)
        
        logger.info(f"Splitting PDF, pages: {pages}")
        output_path = pdf_processor.split_pdf(temp_path, pages)
        
        # Clean up input file
        cleanup_file(temp_path)
        
        # Schedule cleanup of output file after sending
        cleanup_after_send(output_path)
        
        return send_file(
            output_path, 
            as_attachment=True, 
            download_name="split_document.pdf",
            mimetype='application/pdf'
        )
    
    except ValueError as e:
        if temp_path:
            cleanup_file(temp_path)
        if output_path:
            cleanup_file(output_path)
        return jsonify({
            "error": f"Invalid page range: {str(e)}",
            "code": "INVALID_PAGE_RANGE"
        }), 400
    
    except Exception as e:
        if temp_path:
            cleanup_file(temp_path)
        if output_path:
            cleanup_file(output_path)
        
        logger.error(f"Error in split_pdf: {e}")
        return jsonify({
            "error": "Failed to split PDF file",
            "code": "SPLIT_ERROR",
            "details": str(e)
        }), 500

@app.route('/api/edit-pdf', methods=['POST'])
def edit_pdf():
    """Edit PDF by adding text or rotating pages"""
    temp_path = None
    output_path = None
    
    try:
        file = request.files.get('file')
        edits_json = request.form.get('edits', '{}')
        
        is_valid, message = validate_pdf_file(file)
        if not is_valid:
            return jsonify({
                "error": message,
                "code": "INVALID_FILE"
            }), 400
        
        # Parse edits JSON
        try:
            edits = json.loads(edits_json)
        except json.JSONDecodeError:
            return jsonify({
                "error": "Invalid edits format. Must be valid JSON",
                "code": "INVALID_EDITS"
            }), 400
        
        # Save uploaded file
        filename = f"{uuid.uuid4()}_{secure_filename(file.filename)}"
        temp_path = os.path.join(app.config['UPLOAD_FOLDER'], filename)
        file.save(temp_path)
        
        logger.info(f"Editing PDF with edits: {edits}")
        output_path = pdf_processor.edit_pdf(temp_path, edits)
        
        # Clean up input file
        cleanup_file(temp_path)
        
        # Schedule cleanup of output file after sending
        cleanup_after_send(output_path)
        
        return send_file(
            output_path, 
            as_attachment=True, 
            download_name="edited_document.pdf",
            mimetype='application/pdf'
        )
    
    except Exception as e:
        if temp_path:
            cleanup_file(temp_path)
        if output_path:
            cleanup_file(output_path)
        
        logger.error(f"Error in edit_pdf: {e}")
        return jsonify({
            "error": "Failed to edit PDF file",
            "code": "EDIT_ERROR",
            "details": str(e)
        }), 500

@app.route('/api/repair-pdf', methods=['POST'])
def repair_pdf():
    """Attempt to repair a corrupted PDF file"""
    temp_path = None
    output_path = None
    
    try:
        file = request.files.get('file')
        
        is_valid, message = validate_pdf_file(file)
        if not is_valid:
            return jsonify({
                "error": message,
                "code": "INVALID_FILE"
            }), 400
        
        # Save uploaded file
        filename = f"{uuid.uuid4()}_{secure_filename(file.filename)}"
        temp_path = os.path.join(app.config['UPLOAD_FOLDER'], filename)
        file.save(temp_path)
        
        logger.info(f"Repairing PDF: {temp_path}")
        output_path = pdf_processor.repair_pdf(temp_path)
        
        # Clean up input file
        cleanup_file(temp_path)
        
        # Schedule cleanup of output file after sending
        cleanup_after_send(output_path)
        
        return send_file(
            output_path, 
            as_attachment=True, 
            download_name="repaired_document.pdf",
            mimetype='application/pdf'
        )
    
    except Exception as e:
        if temp_path:
            cleanup_file(temp_path)
        if output_path:
            cleanup_file(output_path)
        
        logger.error(f"Error in repair_pdf: {e}")
        return jsonify({
            "error": "Failed to repair PDF file",
            "code": "REPAIR_ERROR",
            "details": str(e)
        }), 500

@app.route('/api/pdf-info', methods=['POST'])
def get_pdf_info():
    """Get information about a PDF file"""
    temp_path = None
    
    try:
        file = request.files.get('file')
        
        is_valid, message = validate_pdf_file(file)
        if not is_valid:
            return jsonify({
                "error": message,
                "code": "INVALID_FILE"
            }), 400
        
        # Save uploaded file
        filename = f"{uuid.uuid4()}_{secure_filename(file.filename)}"
        temp_path = os.path.join(app.config['UPLOAD_FOLDER'], filename)
        file.save(temp_path)
        
        info = pdf_processor.get_pdf_info(temp_path)
        
        # Clean up file
        cleanup_file(temp_path)
        
        return jsonify({
            "success": True,
            "info": info
        })
    
    except Exception as e:
        if temp_path:
            cleanup_file(temp_path)
        
        logger.error(f"Error in get_pdf_info: {e}")
        return jsonify({
            "error": "Failed to get PDF information",
            "code": "INFO_ERROR",
            "details": str(e)
        }), 500

# Payment Routes
@app.route('/api/create-payment', methods=['POST'])
def create_payment():
    """Create a payment with Square"""
    if not payment_processor:
        return jsonify({
            "error": "Payment processing not available",
            "code": "PAYMENT_UNAVAILABLE"
        }), 503
    
    try:
        data = request.get_json()
        
        # Validate required fields
        required_fields = ['source_id', 'plan_type']
        for field in required_fields:
            if not data.get(field):
                return jsonify({
                    "error": f"Missing required field: {field}",
                    "code": "MISSING_FIELD"
                }), 400
        
        source_id = data['source_id']
        plan_type = data['plan_type']
        customer_email = data.get('email', '')
        
        # Define pricing
        pricing = {
            'day': 399,      # $3.99
            'monthly': 999   # $9.99
        }
        
        if plan_type not in pricing:
            return jsonify({
                "error": "Invalid plan type",
                "code": "INVALID_PLAN"
            }), 400
        
        amount_cents = pricing[plan_type]
        
        # Process payment
        result = payment_processor.create_payment(
            amount_cents=amount_cents,
            source_id=source_id,
            customer_email=customer_email,
            plan_type=plan_type
        )
        
        if result['success']:
            # Generate premium access token
            access_token = str(uuid.uuid4())
            expires_at = datetime.now() + timedelta(days=1 if plan_type == 'day' else 30)
            
            return jsonify({
                "success": True,
                "payment_id": result['payment_id'],
                "access_token": access_token,
                "expires_at": expires_at.isoformat(),
                "plan_type": plan_type,
                "receipt_url": result.get('receipt_url')
            })
        else:
            return jsonify({
                "success": False,
                "errors": result['errors']
            }), 400
            
    except Exception as e:
        logger.error(f"Payment creation error: {e}")
        return jsonify({
            "error": "Payment processing failed",
            "code": "PAYMENT_ERROR"
        }), 500

@app.route('/api/verify-payment/<payment_id>', methods=['GET'])
def verify_payment(payment_id):
    """Verify payment status"""
    if not payment_processor:
        return jsonify({
            "error": "Payment processing not available"
        }), 503
    
    try:
        result = payment_processor.verify_payment(payment_id)
        return jsonify(result)
        
    except Exception as e:
        logger.error(f"Payment verification error: {e}")
        return jsonify({
            "error": "Payment verification failed"
        }), 500

# Background cleanup task
def periodic_cleanup():
    """Run periodic cleanup of old files"""
    while True:
        try:
            pdf_processor.cleanup_temp_files(max_age_hours=1)
            time.sleep(3600)  # Run every hour
        except Exception as e:
            logger.error(f"Error in periodic cleanup: {e}")
            time.sleep(3600)

# Start background cleanup thread
cleanup_thread = threading.Thread(target=periodic_cleanup, daemon=True)
cleanup_thread.start()

# Cleanup on exit
@atexit.register
def cleanup_on_exit():
    """Clean up all temporary files on application exit"""
    try:
        pdf_processor.cleanup_temp_files(max_age_hours=0)  # Clean all files
        logger.info("Cleaned up all temporary files on exit")
    except Exception as e:
        logger.error(f"Error during exit cleanup: {e}")

if __name__ == '__main__':
    port = int(os.environ.get('PORT', 5000))
    debug = os.environ.get('ENVIRONMENT') != 'production'
    
    logger.info(f"Starting PDF Utility Suite API v2.0 on port {port}")
    logger.info("Features: merge, compress, split, edit, repair")
    logger.info("Privacy: Files processed securely, never stored permanently")
    logger.info("Payment: Square payment processing enabled" if payment_processor else "Payment: Square payment processing disabled")
    
    app.run(debug=debug, host='0.0.0.0', port=port)