import { batchText } from './batch-label';
import { BusinessProfile, Invoice, InvoiceSettings } from '@/types/models';
import { formatCurrency, formatPaiseToRupeeString } from '../calculations/money';
import { buildUpiPayUri, generateQrDataUrl } from '../utils/qr';
import { generateReceiptHtml } from './receipt-templates';

export async function generateInvoicePdf(
  invoice: Invoice,
  business: BusinessProfile,
  invoiceSettings: InvoiceSettings
): Promise<any> {
  const { default: jsPDF } = await import('jspdf');
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  // High-fidelity HTML-to-Canvas A4 render in browser (supports ₹, Kannada, Hindi & UPI QR)
  if (typeof document !== 'undefined') {
    try {
      let upiQrDataUrl: string | undefined;
      if (invoiceSettings.showUpiQr && business.bankDetails?.upiId && invoice.status !== 'cancelled' && invoice.balanceDuePaise > 0) {
        const uriRes = buildUpiPayUri({
          upiId: business.bankDetails.upiId,
          businessName: business.name,
          invoiceNumber: invoice.invoiceNumber,
          amountPaise: invoice.balanceDuePaise,
        });
        if (uriRes.success) {
          upiQrDataUrl = await generateQrDataUrl(uriRes.uri, { errorCorrectionLevel: 'Q' });
        }
      }

      const html = generateReceiptHtml(invoice, business, invoiceSettings, 'a4', upiQrDataUrl);
      const container = document.createElement('div');
      container.style.position = 'fixed';
      container.style.left = '-9999px';
      container.style.top = '0';
      container.style.width = '703px'; // 186 mm between A4 margins
      container.style.background = '#ffffff';
      container.style.color = '#111111';
      container.innerHTML = html;
      document.body.appendChild(container);

      try {
        const { default: html2canvas } = await import('html2canvas');
        await document.fonts.ready;
        await Promise.all(Array.from(container.querySelectorAll('img'), image => image.decode()));
        const margin = 12;
        const width = doc.internal.pageSize.getWidth() - margin * 2;
        const mmPerPixel = width / container.offsetWidth;
        const maxHeight = Math.floor((doc.internal.pageSize.getHeight() - margin * 2) / mmPerPixel);
        const top = container.getBoundingClientRect().top;
        const blocks = Array.from(container.querySelectorAll(
          '.header, .meta-table, .items-table tr, .totals-table, .tax-table, .payment-code, .footer'
        ), element => element.getBoundingClientRect());
        // Render one page at a time to avoid browser canvas limits on long sales.
        for (let start = 0; start < container.scrollHeight;) {
          let end = Math.min(start + maxHeight, container.scrollHeight);
          for (const block of blocks) {
            const before = Math.floor(block.top - top);
            if (before > start && before < end && block.bottom - top > end) {
              end = before;
              break;
            }
          }
          const height = end - start;
          const canvas = await html2canvas(container, {
            y: start, height, scale: 2, backgroundColor: '#ffffff', useCORS: true,
          });
          if (start) doc.addPage();
          doc.addImage(canvas, 'PNG', margin, margin, width, height * mmPerPixel);
          start = end;
        }
        return doc;
      } finally {
        document.body.removeChild(container);
      }
    } catch (err) {
      console.warn('HTML-to-PDF render failed, falling back to vector jsPDF:', err);
    }
  }

  const pageWidth = doc.internal.pageSize.getWidth();
  let y = 15;

  // Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(22, 45, 36); // #162d24 forest
  doc.text(business.name, pageWidth / 2, y, { align: 'center' });
  y += 5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(80, 80, 80);
  if (business.tagline) {
    doc.text(business.tagline, pageWidth / 2, y, { align: 'center' });
    y += 4;
  }
  doc.text(business.address, pageWidth / 2, y, { align: 'center' });
  y += 4;
  doc.text(`Phone: ${business.phone} ${business.email ? `| Email: ${business.email}` : ''}`, pageWidth / 2, y, { align: 'center' });
  y += 4;
  if (business.gstin && invoiceSettings.showGstin) {
    doc.text(`GSTIN: ${business.gstin} | State: ${business.state}`, pageWidth / 2, y, { align: 'center' });
    y += 5;
  }

  // Divider line
  y += 2;
  doc.setDrawColor(200, 200, 200);
  doc.setLineWidth(0.3);
  doc.line(14, y, pageWidth - 14, y);
  y += 6;

  // Invoice & Customer Info Box
  doc.setFontSize(9);
  doc.setTextColor(40, 40, 40);
  doc.setFont('helvetica', 'bold');
  doc.text(`Tax Invoice: ${invoice.invoiceNumber}`, 14, y);
  doc.text(`Date: ${invoice.date} ${invoice.time}`, pageWidth - 14, y, { align: 'right' });
  y += 5;

  doc.setFont('helvetica', 'normal');
  doc.text(`Billed To: ${invoice.customerName || 'Walk-in Customer'}`, 14, y);
  if (invoice.customerPhone) {
    doc.text(`Phone: ${invoice.customerPhone}`, pageWidth - 14, y, { align: 'right' });
  }
  y += 5;

  if (invoice.customerGstin) {
    doc.text(`Customer GSTIN: ${invoice.customerGstin} (POS: ${invoice.placeOfSupply || business.state})`, 14, y);
    y += 5;
  }

  y += 3;

  // Table Header
  doc.setFillColor(242, 247, 244);
  doc.rect(14, y, pageWidth - 28, 7, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(22, 45, 36);

  doc.text('Item Description', 16, y + 5);
  doc.text('Qty', 90, y + 5, { align: 'right' });
  doc.text('Rate', 115, y + 5, { align: 'right' });
  doc.text('Taxable', 140, y + 5, { align: 'right' });
  doc.text('GST%', 160, y + 5, { align: 'right' });
  doc.text('Total', pageWidth - 16, y + 5, { align: 'right' });
  y += 8;

  // Table Rows
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(40, 40, 40);

  invoice.items.forEach((item) => {

    const itemLabel = item.hsnSac && invoiceSettings.showHsn
      ? `${item.name} [HSN: ${item.hsnSac}]`
      : item.name;

    const lines = doc.splitTextToSize([itemLabel, batchText(item)].filter(Boolean).join(' / '), 60);
    const rowHeight = Math.max(7, lines.length * 5 + 2);
    if (y + rowHeight > 280) {
      doc.addPage();
      y = 15;
    }
    doc.text(lines, 16, y + 4);
    doc.text(`${item.quantity} ${item.unit}`, 90, y + 4, { align: 'right' });
    const uPaise = item.unitPricePaise ?? Math.round(item.unitPrice * 100);
    doc.text(formatPaiseToRupeeString(uPaise), 115, y + 4, { align: 'right' });
    doc.text(formatPaiseToRupeeString(item.taxablePaise), 140, y + 4, { align: 'right' });
    doc.text(`${item.gstRate}%`, 160, y + 4, { align: 'right' });
    doc.text(formatPaiseToRupeeString(item.lineTotalPaise), pageWidth - 16, y + 4, { align: 'right' });

    y += rowHeight;
    doc.setDrawColor(240, 240, 240);
    doc.line(14, y, pageWidth - 14, y);
  });

  y += 4;

  // Summary box on the right
  const summaryX = pageWidth - 80;
  doc.setFontSize(8.5);

  const addSummaryRow = (label: string, value: string, isBold = false) => {
    if (isBold) {
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(22, 45, 36);
    } else {
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(70, 70, 70);
    }
    doc.text(label, summaryX, y);
    doc.text(value, pageWidth - 16, y, { align: 'right' });
    y += 4.5;
  };

  addSummaryRow('Subtotal (Gross):', formatCurrency(invoice.subtotalGrossPaise));
  if (invoice.totalDiscountPaise > 0) {
    addSummaryRow('Total Discounts:', `-${formatCurrency(invoice.totalDiscountPaise)}`);
  }
  addSummaryRow('Taxable Amount:', formatCurrency(invoice.taxableTotalPaise));

  if (invoice.isInterState) {
    addSummaryRow('IGST:', formatCurrency(invoice.igstTotalPaise));
  } else {
    addSummaryRow('CGST:', formatCurrency(invoice.cgstTotalPaise));
    addSummaryRow('SGST:', formatCurrency(invoice.sgstTotalPaise));
  }

  if (invoice.additionalChargesPaise > 0) {
    addSummaryRow('Additional Charges:', formatCurrency(invoice.additionalChargesPaise));
  }
  if (invoice.roundOffPaise !== 0) {
    addSummaryRow('Round Off:', `${invoice.roundOffPaise > 0 ? '+' : ''}${formatCurrency(invoice.roundOffPaise)}`);
  }

  y += 1;
  doc.setDrawColor(22, 45, 36);
  doc.line(summaryX, y, pageWidth - 16, y);
  y += 4;

  addSummaryRow('Grand Total:', formatCurrency(invoice.grandTotalPaise), true);
  addSummaryRow('Paid Amount:', formatCurrency(invoice.totalPaidPaise));

  if (invoice.balanceDuePaise > 0) {
    doc.setTextColor(185, 28, 28);
    addSummaryRow('Balance Due:', formatCurrency(invoice.balanceDuePaise), true);
  }

  y += 6;

  // Footer notes, bank details & UPI QR
  if (invoiceSettings.showBankDetails && business.bankDetails) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(90, 90, 90);
    doc.text(
      `Bank: ${business.bankDetails.bankName} | A/C: ${business.bankDetails.accountNumber} | IFSC: ${business.bankDetails.ifsc}`,
      14,
      y
    );
    y += 4;
  }

  if (invoiceSettings.showUpiQr && business.bankDetails?.upiId && invoice.status !== 'cancelled' && invoice.balanceDuePaise > 0) {
    try {
      const uriRes = buildUpiPayUri({
        upiId: business.bankDetails.upiId,
        businessName: business.name,
        invoiceNumber: invoice.invoiceNumber,
        amountPaise: invoice.balanceDuePaise,
      });
      if (uriRes.success) {
        const dataUrl = await generateQrDataUrl(uriRes.uri, { errorCorrectionLevel: 'Q' });
        doc.addImage(dataUrl, 'PNG', pageWidth - 42, Math.max(y - 2, 160), 28, 28);
        doc.setFontSize(7);
        doc.setTextColor(70, 70, 70);
        doc.text('Scan & Pay (UPI)', pageWidth - 28, Math.max(y - 2, 160) + 31, { align: 'center' });
      }
    } catch (err) {
      console.warn('PDF UPI QR skipped:', err);
    }
  }

  doc.setFontSize(7.5);
  doc.setTextColor(120, 120, 120);
  doc.text(invoiceSettings.invoiceFooterText || 'Thank you for your business!', pageWidth / 2, y + 4, { align: 'center' });

  return doc;
}

export async function downloadInvoicePdf(
  invoice: Invoice,
  business: BusinessProfile,
  invoiceSettings: InvoiceSettings
): Promise<void> {
  const doc = await generateInvoicePdf(invoice, business, invoiceSettings);
  doc.save(`${invoice.invoiceNumber}.pdf`);
}

export async function shareInvoicePdf(
  invoice: Invoice,
  business: BusinessProfile,
  invoiceSettings: InvoiceSettings
): Promise<void> {
  const doc = await generateInvoicePdf(invoice, business, invoiceSettings);
  const pdfBlob = doc.output('blob');
  const file = new File([pdfBlob], `${invoice.invoiceNumber}.pdf`, { type: 'application/pdf' });

  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({
        title: `Invoice ${invoice.invoiceNumber}`,
        text: `Tax Invoice from ${business.name}`,
        files: [file],
      });
      return;
    } catch (err) {
      // User cancelled share or fallback
    }
  }

  // Fallback: download
  doc.save(`${invoice.invoiceNumber}.pdf`);
}

