import os
import uuid
import logging
from datetime import datetime
from PyPDF2 import PdfReader, PdfWriter
from PyPDF2.errors import PdfReadError
from PIL import Image
import tempfile
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import letter
from reportlab.lib.colors import black
import io
import fitz  # PyMuPDF for better compression

logger = logging.getLogger(__name__)

class PDFProcessor:
    def __init__(self):
        self.temp_dir = os.environ.get('UPLOAD_FOLDER', '/tmp/pdf_uploads')
        os.makedirs(self.temp_dir, exist_ok=True)
        logger.info(f"PDFProcessor initialized with temp_dir: {self.temp_dir}")
    
    def merge_pdfs(self, pdf_paths):
        """
        Merge multiple PDF files into one
        
        Args:
            pdf_paths (list): List of file paths to PDF files
            
        Returns:
            str: Path to the merged PDF file
        """
        if not pdf_paths or len(pdf_paths) < 2:
            raise ValueError("At least 2 PDF files are required for merging")
        
        writer = PdfWriter()
        
        try:
            for i, path in enumerate(pdf_paths):
                if not os.path.exists(path):
                    raise FileNotFoundError(f"File not found: {path}")
                
                logger.info(f"Processing file {i+1}/{len(pdf_paths)}: {path}")
                
                try:
                    with open(path, 'rb') as file:
                        reader = PdfReader(file)
                        
                        # Check if PDF is encrypted
                        if reader.is_encrypted:
                            logger.warning(f"Encrypted PDF detected: {path}")
                            raise ValueError(f"Encrypted PDFs are not supported (file {i+1})")
                        
                        # Add all pages from this PDF
                        for page_num in range(len(reader.pages)):
                            page = reader.pages[page_num]
                            writer.add_page(page)
                            
                        logger.info(f"Added {len(reader.pages)} pages from {path}")
                        
                except Exception as e:
                    logger.error(f"Error processing file {path}: {e}")
                    raise ValueError(f"Failed to process file {i+1}: {str(e)}")
            
            # Generate output filename
            output_filename = f"merged_{uuid.uuid4().hex[:8]}_{datetime.now().strftime('%Y%m%d_%H%M%S')}.pdf"
            output_path = os.path.join(self.temp_dir, output_filename)
            
            # Write merged PDF
            with open(output_path, 'wb') as output_file:
                writer.write(output_file)
            
            logger.info(f"Successfully merged {len(pdf_paths)} files into {output_path}")
            return output_path
            
        except Exception as e:
            logger.error(f"Error merging PDFs: {e}")
            raise Exception(f"Failed to merge PDFs: {str(e)}")
    
    def compress_pdf(self, pdf_path, quality='medium'):
        """
        Compress a PDF file using PyMuPDF for better compression
        
        Args:
            pdf_path (str): Path to the PDF file to compress
            quality (str): Compression quality - 'low', 'medium', or 'high'
            
        Returns:
            str: Path to the compressed PDF file
        """
        if not os.path.exists(pdf_path):
            raise FileNotFoundError(f"File not found: {pdf_path}")
        
        quality_settings = {
            'low': {'deflate_level': 9, 'image_quality': 30, 'color_space': 'gray'},
            'medium': {'deflate_level': 6, 'image_quality': 60, 'color_space': 'rgb'},
            'high': {'deflate_level': 3, 'image_quality': 85, 'color_space': 'rgb'}
        }
        
        settings = quality_settings.get(quality, quality_settings['medium'])
        
        try:
            # Open PDF with PyMuPDF for better compression
            doc = fitz.open(pdf_path)
            
            # Generate output filename
            output_filename = f"compressed_{quality}_{uuid.uuid4().hex[:8]}_{datetime.now().strftime('%Y%m%d_%H%M%S')}.pdf"
            output_path = os.path.join(self.temp_dir, output_filename)
            
            # Save with compression settings
            doc.save(
                output_path,
                garbage=4,  # Remove unused objects
                deflate=True,  # Compress content streams
                deflate_images=True,  # Compress images
                deflate_fonts=True,  # Compress fonts
                linear=True  # Linearize for web viewing
            )
            
            doc.close()
            
            # Calculate compression ratio
            original_size = os.path.getsize(pdf_path)
            compressed_size = os.path.getsize(output_path)
            compression_ratio = (1 - compressed_size / original_size) * 100 if original_size > 0 else 0
            
            logger.info(f"Compressed PDF: {original_size} -> {compressed_size} bytes ({compression_ratio:.1f}% reduction)")
            return output_path
            
        except Exception as e:
            logger.error(f"Error compressing PDF with PyMuPDF: {e}")
            # Fallback to PyPDF2 compression
            return self._compress_with_pypdf2(pdf_path, quality)
    
    def _compress_with_pypdf2(self, pdf_path, quality):
        """Fallback compression using PyPDF2"""
        try:
            with open(pdf_path, 'rb') as file:
                reader = PdfReader(file)
                
                if reader.is_encrypted:
                    raise ValueError("Encrypted PDFs are not supported for compression")
                
                writer = PdfWriter()
                
                # Process each page
                for page_num, page in enumerate(reader.pages):
                    # Compress content streams
                    page.compress_content_streams()
                    writer.add_page(page)
                    logger.debug(f"Processed page {page_num + 1}/{len(reader.pages)}")
                
                # Generate output filename
                output_filename = f"compressed_{quality}_{uuid.uuid4().hex[:8]}_{datetime.now().strftime('%Y%m%d_%H%M%S')}.pdf"
                output_path = os.path.join(self.temp_dir, output_filename)
                
                # Write compressed PDF
                with open(output_path, 'wb') as output_file:
                    writer.write(output_file)
                
                return output_path
                
        except Exception as e:
            logger.error(f"Error compressing PDF with PyPDF2: {e}")
            raise Exception(f"Failed to compress PDF: {str(e)}")
    
    def split_pdf(self, pdf_path, page_range):
        """
        Split a PDF file by extracting specific pages
        
        Args:
            pdf_path (str): Path to the PDF file to split
            page_range (str): Page range specification (e.g., "1-3", "1,3,5", "2-")
            
        Returns:
            str: Path to the split PDF file
        """
        if not os.path.exists(pdf_path):
            raise FileNotFoundError(f"File not found: {pdf_path}")
        
        try:
            with open(pdf_path, 'rb') as file:
                reader = PdfReader(file)
                
                if reader.is_encrypted:
                    raise ValueError("Encrypted PDFs are not supported for splitting")
                
                total_pages = len(reader.pages)
                logger.info(f"PDF has {total_pages} pages")
                
                # Parse page range
                pages_to_extract = self._parse_page_range(page_range, total_pages)
                
                if not pages_to_extract:
                    raise ValueError("No valid pages specified for extraction")
                
                writer = PdfWriter()
                
                # Extract specified pages
                for page_num in sorted(pages_to_extract):
                    if 1 <= page_num <= total_pages:
                        page = reader.pages[page_num - 1]  # Convert to 0-indexed
                        writer.add_page(page)
                        logger.debug(f"Extracted page {page_num}")
                    else:
                        logger.warning(f"Page {page_num} is out of range (1-{total_pages})")
                
                if len(writer.pages) == 0:
                    raise ValueError("No valid pages were extracted")
                
                # Generate output filename
                page_range_safe = page_range.replace('/', '_').replace('\\', '_').replace(',', '_')
                output_filename = f"split_{page_range_safe}_{uuid.uuid4().hex[:8]}_{datetime.now().strftime('%Y%m%d_%H%M%S')}.pdf"
                output_path = os.path.join(self.temp_dir, output_filename)
                
                # Write split PDF
                with open(output_path, 'wb') as output_file:
                    writer.write(output_file)
                
                logger.info(f"Split PDF: extracted {len(writer.pages)} pages to {output_path}")
                return output_path
                
        except PdfReadError as e:
            logger.error(f"PDF read error: {e}")
            raise ValueError(f"Invalid or corrupted PDF file: {str(e)}")
        except Exception as e:
            logger.error(f"Error splitting PDF: {e}")
            raise Exception(f"Failed to split PDF: {str(e)}")
    
    def edit_pdf(self, pdf_path, edits):
        """
        Edit PDF by adding text or rotating pages
        
        Args:
            pdf_path (str): Path to the PDF file to edit
            edits (dict): Dictionary containing edit instructions
        
        Returns:
            str: Path to the edited PDF file
        """
        if not os.path.exists(pdf_path):
            raise FileNotFoundError(f"File not found: {pdf_path}")
        
        try:
            with open(pdf_path, 'rb') as file:
                reader = PdfReader(file)
                
                if reader.is_encrypted:
                    raise ValueError("Encrypted PDFs are not supported for editing")
                
                writer = PdfWriter()
                
                # Process each page
                for page_num, page in enumerate(reader.pages):
                    current_page = page_num + 1
                    
                    # Apply rotation if specified
                    if 'rotate_pages' in edits:
                        for rotation_info in edits['rotate_pages']:
                            if rotation_info.get('page') == current_page:
                                rotation = rotation_info.get('rotation', 0)
                                if rotation in [90, 180, 270]:
                                    page.rotate(rotation)
                                    logger.debug(f"Rotated page {current_page} by {rotation} degrees")
                    
                    writer.add_page(page)
                
                # Add text overlays if specified
                if 'add_text' in edits:
                    writer = self._add_text_overlays(writer, edits['add_text'])
                
                # Generate output filename
                output_filename = f"edited_{uuid.uuid4().hex[:8]}_{datetime.now().strftime('%Y%m%d_%H%M%S')}.pdf"
                output_path = os.path.join(self.temp_dir, output_filename)
                
                # Write edited PDF
                with open(output_path, 'wb') as output_file:
                    writer.write(output_file)
                
                logger.info(f"Successfully edited PDF: {output_path}")
                return output_path
                
        except Exception as e:
            logger.error(f"Error editing PDF: {e}")
            raise Exception(f"Failed to edit PDF: {str(e)}")
    
    def repair_pdf(self, pdf_path):
        """
        Attempt to repair a corrupted PDF file
        
        Args:
            pdf_path (str): Path to the PDF file to repair
            
        Returns:
            str: Path to the repaired PDF file
        """
        if not os.path.exists(pdf_path):
            raise FileNotFoundError(f"File not found: {pdf_path}")
        
        try:
            # Try PyMuPDF first as it's more robust
            try:
                doc = fitz.open(pdf_path)
                
                # Generate output filename
                output_filename = f"repaired_{uuid.uuid4().hex[:8]}_{datetime.now().strftime('%Y%m%d_%H%M%S')}.pdf"
                output_path = os.path.join(self.temp_dir, output_filename)
                
                # Save with repair options
                doc.save(output_path, garbage=4, deflate=True)
                doc.close()
                
                logger.info(f"Repaired PDF using PyMuPDF: {output_path}")
                return output_path
                
            except Exception as pymupdf_error:
                logger.warning(f"PyMuPDF repair failed: {pymupdf_error}")
                # Fallback to PyPDF2
                return self._repair_with_pypdf2(pdf_path)
                
        except Exception as e:
            logger.error(f"Error repairing PDF: {e}")
            raise Exception(f"Failed to repair PDF: {str(e)}")
    
    def _repair_with_pypdf2(self, pdf_path):
        """Fallback repair using PyPDF2"""
        try:
            with open(pdf_path, 'rb') as file:
                reader = PdfReader(file, strict=False)
                writer = PdfWriter()
                
                repaired_pages = 0
                total_pages = len(reader.pages)
                
                for page_num in range(total_pages):
                    try:
                        page = reader.pages[page_num]
                        # Try to access page content to test if it's readable
                        _ = page.extract_text()
                        writer.add_page(page)
                        repaired_pages += 1
                        
                    except Exception as page_error:
                        logger.warning(f"Skipping corrupted page {page_num + 1}: {page_error}")
                        continue
                
                if repaired_pages == 0:
                    raise ValueError("No pages could be recovered from the PDF")
                
                # Generate output filename
                output_filename = f"repaired_{uuid.uuid4().hex[:8]}_{datetime.now().strftime('%Y%m%d_%H%M%S')}.pdf"
                output_path = os.path.join(self.temp_dir, output_filename)
                
                # Write repaired PDF
                with open(output_path, 'wb') as output_file:
                    writer.write(output_file)
                
                logger.info(f"Repaired PDF with PyPDF2: recovered {repaired_pages}/{total_pages} pages")
                return output_path
                
        except Exception as e:
            raise Exception(f"Failed to repair PDF with PyPDF2: {str(e)}")
    
    def get_pdf_info(self, pdf_path):
        """
        Get information about a PDF file
        
        Args:
            pdf_path (str): Path to the PDF file
            
        Returns:
            dict: PDF information including page count, size, etc.
        """
        if not os.path.exists(pdf_path):
            raise FileNotFoundError(f"File not found: {pdf_path}")
        
        try:
            with open(pdf_path, 'rb') as file:
                reader = PdfReader(file)
                
                file_size = os.path.getsize(pdf_path)
                page_count = len(reader.pages)
                
                info = {
                    'page_count': page_count,
                    'file_size': file_size,
                    'file_size_mb': round(file_size / (1024 * 1024), 2),
                    'is_encrypted': reader.is_encrypted,
                    'metadata': {}
                }
                
                # Get metadata if available
                if reader.metadata:
                    metadata = reader.metadata
                    info['metadata'] = {
                        'title': str(metadata.get('/Title', '')),
                        'author': str(metadata.get('/Author', '')),
                        'subject': str(metadata.get('/Subject', '')),
                        'creator': str(metadata.get('/Creator', '')),
                        'producer': str(metadata.get('/Producer', '')),
                        'creation_date': str(metadata.get('/CreationDate', '')),
                        'modification_date': str(metadata.get('/ModDate', ''))
                    }
                
                logger.info(f"PDF info retrieved: {page_count} pages, {file_size} bytes")
                return info
                
        except PdfReadError as e:
            logger.error(f"PDF read error: {e}")
            raise ValueError(f"Invalid or corrupted PDF file: {str(e)}")
        except Exception as e:
            logger.error(f"Error getting PDF info: {e}")
            raise Exception(f"Failed to get PDF information: {str(e)}")
    
    def _add_text_overlays(self, writer, text_additions):
        """Add text overlays to PDF pages"""
        try:
            for text_info in text_additions:
                page_num = text_info.get('page', 1) - 1  # Convert to 0-indexed
                x = text_info.get('x', 100)
                y = text_info.get('y', 100)
                text = text_info.get('text', '')
                font_size = text_info.get('font_size', 12)
                
                if page_num < len(writer.pages) and text.strip():
                    # Create text overlay
                    packet = io.BytesIO()
                    can = canvas.Canvas(packet, pagesize=letter)
                    can.setFont("Helvetica", font_size)
                    can.setFillColor(black)
                    can.drawString(x, y, text)
                    can.save()
                    
                    # Move to the beginning of the StringIO buffer
                    packet.seek(0)
                    
                    # Create overlay PDF
                    overlay_pdf = PdfReader(packet)
                    overlay_page = overlay_pdf.pages[0]
                    
                    # Merge overlay with existing page
                    writer.pages[page_num].merge_page(overlay_page)
                    logger.debug(f"Added text '{text}' to page {page_num + 1}")
            
            return writer
            
        except Exception as e:
            logger.error(f"Error adding text overlays: {e}")
            return writer
    
    def _parse_page_range(self, page_range, total_pages):
        """
        Parse page range string into list of page numbers
        
        Args:
            page_range (str): Page range specification
            total_pages (int): Total number of pages in the PDF
            
        Returns:
            list: List of page numbers to extract
        """
        pages = set()
        
        try:
            # Split by commas to handle multiple ranges/numbers
            parts = [part.strip() for part in page_range.split(',') if part.strip()]
            
            for part in parts:
                if '-' in part:
                    # Handle range (e.g., "1-3", "5-", "-10")
                    if part.count('-') > 1:
                        raise ValueError(f"Invalid range format: {part}")
                    
                    range_parts = part.split('-', 1)
                    
                    if part.startswith('-'):
                        # Range from beginning (e.g., "-5" means "1-5")
                        start = 1
                        end = int(range_parts[1]) if range_parts[1] else total_pages
                    elif part.endswith('-'):
                        # Range to end (e.g., "5-" means "5 to end")
                        start = int(range_parts[0])
                        end = total_pages
                    else:
                        # Normal range (e.g., "2-5")
                        start = int(range_parts[0])
                        end = int(range_parts[1])
                    
                    # Add pages in range
                    for page_num in range(start, min(end + 1, total_pages + 1)):
                        if page_num > 0:
                            pages.add(page_num)
                            
                else:
                    # Single page number
                    page_num = int(part)
                    if 1 <= page_num <= total_pages:
                        pages.add(page_num)
            
            return list(pages)
            
        except ValueError as e:
            logger.error(f"Error parsing page range '{page_range}': {e}")
            raise ValueError(f"Invalid page range format: {page_range}")
    
    def cleanup_temp_files(self, max_age_hours=1):
        """
        Clean up temporary files older than specified age
        
        Args:
            max_age_hours (int): Maximum age of files to keep in hours
        """
        try:
            current_time = datetime.now()
            cutoff_time = current_time.timestamp() - (max_age_hours * 3600)
            
            cleaned_count = 0
            for filename in os.listdir(self.temp_dir):
                filepath = os.path.join(self.temp_dir, filename)
                
                if os.path.isfile(filepath):
                    file_age = os.path.getctime(filepath)
                    
                    if file_age < cutoff_time:
                        try:
                            os.remove(filepath)
                            cleaned_count += 1
                            logger.debug(f"Cleaned up old temp file: {filepath}")
                        except Exception as e:
                            logger.error(f"Failed to remove temp file {filepath}: {e}")
            
            if cleaned_count > 0:
                logger.info(f"Cleaned up {cleaned_count} old temporary files")
                
        except Exception as e:
            logger.error(f"Error during temp file cleanup: {e}")