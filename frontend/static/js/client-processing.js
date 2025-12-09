class ClientSideProcessor {
    constructor() {
        this.PDFLib = window.PDFLib;
        if (!this.PDFLib) {
            console.warn('PDF-lib not loaded. Client-side processing unavailable.');
        }
    }

    async mergePDFs(files) {
        if (!this.PDFLib) {
            throw new Error('PDF-lib not available');
        }

        try {
            const { PDFDocument } = this.PDFLib;
            const mergedPdf = await PDFDocument.create();

            for (const file of files) {
                const arrayBuffer = await file.arrayBuffer();
                const pdf = await PDFDocument.load(arrayBuffer);
                const copiedPages = await mergedPdf.copyPages(pdf, pdf.getPageIndices());
                copiedPages.forEach((page) => mergedPdf.addPage(page));
            }

            const mergedPdfBytes = await mergedPdf.save();
            return new Blob([mergedPdfBytes], { type: 'application/pdf' });
        } catch (error) {
            console.error('Client-side merge failed:', error);
            throw error;
        }
    }

    async splitPDF(file, pageRange) {
        if (!this.PDFLib) {
            throw new Error('PDF-lib not available');
        }

        try {
            const { PDFDocument } = this.PDFLib;
            const arrayBuffer = await file.arrayBuffer();
            const pdf = await PDFDocument.load(arrayBuffer);
            
            const totalPages = pdf.getPageCount();
            const pagesToExtract = this.parsePageRange(pageRange, totalPages);
            
            const splitPdf = await PDFDocument.create();
            const copiedPages = await splitPdf.copyPages(pdf, pagesToExtract.map(p => p - 1)); // Convert to 0-indexed
            copiedPages.forEach((page) => splitPdf.addPage(page));

            const splitPdfBytes = await splitPdf.save();
            return new Blob([splitPdfBytes], { type: 'application/pdf' });
        } catch (error) {
            console.error('Client-side split failed:', error);
            throw error;
        }
    }

    parsePageRange(pageRange, totalPages) {
        const pages = new Set();
        const parts = pageRange.split(',').map(part => part.trim());

        for (const part of parts) {
            if (part.includes('-')) {
                const [start, end] = part.split('-').map(p => p.trim());
                const startPage = start === '' ? 1 : parseInt(start);
                const endPage = end === '' ? totalPages : parseInt(end);
                
                for (let i = startPage; i <= Math.min(endPage, totalPages); i++) {
                    pages.add(i);
                }
            } else {
                const pageNum = parseInt(part);
                if (pageNum >= 1 && pageNum <= totalPages) {
                    pages.add(pageNum);
                }
            }
        }

        return Array.from(pages).sort((a, b) => a - b);
    }

    async getPDFInfo(file) {
        if (!this.PDFLib) {
            throw new Error('PDF-lib not available');
        }

        try {
            const { PDFDocument } = this.PDFLib;
            const arrayBuffer = await file.arrayBuffer();
            const pdf = await PDFDocument.load(arrayBuffer);
            
            return {
                pageCount: pdf.getPageCount(),
                title: pdf.getTitle() || '',
                author: pdf.getAuthor() || '',
                subject: pdf.getSubject() || '',
                creator: pdf.getCreator() || '',
                producer: pdf.getProducer() || '',
                fileSize: file.size,
                fileName: file.name
            };
        } catch (error) {
            console.error('Failed to get PDF info:', error);
            throw error;
        }
    }
}