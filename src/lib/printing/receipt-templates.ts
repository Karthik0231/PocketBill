import { batchText } from './batch-label';
import { escapeHtml } from './escape';
import { BusinessProfile, Invoice, InvoiceSettings } from '@/types/models';
import { formatCurrency, formatPaiseToRupeeString } from '../calculations/money';
import { buildUpiPayUri, generateQrDataUrl } from '../utils/qr';

export function generateReceiptHtml(
  invoice: Invoice,
  business: BusinessProfile,
  invoiceSettings: InvoiceSettings,
  format: 'a4' | '80mm' | '58mm',
  upiQrDataUrl?: string
): string {
  const isA4 = format === 'a4';
  const is58mm = format === '58mm';

  const dateStr = invoice.date;
  const timeStr = invoice.time;

  return `
    <div class="print-container ${format}">
      <style>
        @page {
          margin: ${isA4 ? '12mm' : '2mm'};
          size: ${isA4 ? 'A4 portrait' : 'auto'};
        }
        @media print { body { margin: 0; } }
        .print-container {
          box-sizing: border-box;
          width: 100%;
          max-width: ${isA4 ? 'none' : is58mm ? '48mm' : '72mm'};
          overflow-wrap: anywhere;
          font-variant-numeric: tabular-nums;
          display: flow-root;
          font-family: 'Inter', system-ui, -apple-system, sans-serif;
          color: #111;
          margin: 0;
          padding: 0;
          font-size: ${is58mm ? '10px' : isA4 ? '13px' : '12px'};
          line-height: ${is58mm ? '1.2' : '1.4'};
        }
        .print-container .header {
          text-align: center;
          border-bottom: ${isA4 ? '2px solid #28453d' : '1px dashed #444'};
          padding-bottom: 8px;
          margin-bottom: 8px;
        }
        .print-container .b-name {
          font-size: ${isA4 ? '20px' : is58mm ? '13px' : '16px'};
          font-weight: 700;
          text-transform: uppercase;
        }
        .print-container .b-sub {
          font-size: ${is58mm ? '9px' : '11px'};
          color: #333;
        }
        .print-container .meta-table {
          width: 100%;
          margin: 6px 0;
          border-collapse: collapse;
        }
        .print-container .meta-table td {
          padding: 2px 0;
          vertical-align: top;
        }
        .print-container .items-table {
          width: 100%;
          border-collapse: collapse;
          margin: 8px 0;
        }
        .print-container .items-table th {
          border-bottom: ${isA4 ? '1px solid #162d24' : '1px dashed #333'};
          border-top: ${isA4 ? '1px solid #162d24' : '1px dashed #333'};
          padding: 4px 2px;
          text-align: left;
          font-weight: 600;
        }
        .print-container .items-table td {
          padding: 4px 2px;
          border-bottom: ${isA4 ? '1px solid #eee' : 'none'};
        }
        .print-container .text-right { text-align: right; }
        .print-container .text-center { text-align: center; }
        .print-container .divider {
          border-top: 1px dashed #444;
          margin: 6px 0;
        }
        .print-container .totals-table {
          width: 100%;
          margin: 6px 0;
          border-collapse: collapse;
        }
        .print-container .totals-table td {
          padding: 2px 0;
        }
        .print-container .grand-total {
          font-size: ${isA4 ? '16px' : is58mm ? '12px' : '14px'};
          font-weight: 700;
          border-top: 1px solid #000;
          border-bottom: 1px solid #000;
          padding: 4px 0;
        }
        .print-container .tax-table {
          width: 100%;
          font-size: 10px;
          border-collapse: collapse;
          margin: 8px 0;
        }
        .print-container .tax-table th, .print-container .tax-table td {
          border: 1px solid #ccc;
          padding: 2px 4px;
        }
        .print-container .footer {
          text-align: center;
          font-size: ${is58mm ? '9px' : '11px'};
          margin-top: 10px;
          color: #555;
        }
        .print-container thead { display: table-header-group; }
        .print-container tr, .print-container .totals-table, .print-container .footer,
        .print-container .payment-code { break-inside: avoid; }
        .print-container th.text-right { text-align: right; }
        .print-container .items-table { table-layout: fixed; }
        .print-container .items-table th:first-child { width: ${isA4 ? '28%' : '31%'}; }
        .print-container .items-table td { vertical-align: top; }
      </style>

      <div class="header">
        <div class="b-name">${escapeHtml(business.name)}</div>
        ${business.tagline ? `<div class="b-sub">${escapeHtml(business.tagline)}</div>` : ''}
        <div class="b-sub">${escapeHtml(business.address)}</div>
        <div class="b-sub">Phone: ${escapeHtml(business.phone)} ${business.email ? `| Email: ${escapeHtml(business.email)}` : ''}</div>
        ${business.gstin && invoiceSettings.showGstin ? `<div class="b-sub"><strong>GSTIN:</strong> ${escapeHtml(business.gstin)} | State: ${escapeHtml(business.state)}</div>` : ''}
      </div>

      ${invoice.status === 'cancelled' ? `
        <div style="border: 2px dashed #dc2626; color: #dc2626; font-weight: bold; text-align: center; padding: 6px; margin: 8px 0; font-size: ${isA4 ? '14px' : '11px'}; letter-spacing: 1px;">
          *** CANCELLED INVOICE (VOID) ***
          <div style="font-size: 9px; font-weight: normal; margin-top: 2px;">THIS TRANSACTION HAS BEEN CANCELLED AND VOIDED</div>
        </div>
      ` : ''}

      <table class="meta-table">
        <tr>
          <td><strong>Invoice:</strong> ${escapeHtml(invoice.invoiceNumber)}</td>
          <td class="text-right"><strong>Date:</strong> ${escapeHtml(dateStr)} ${escapeHtml(timeStr)}</td>
        </tr>
        <tr>
          <td><strong>Customer:</strong> ${escapeHtml(invoice.customerName || 'Walk-in Customer')}</td>
          <td class="text-right">${invoice.customerPhone ? `Ph: ${escapeHtml(invoice.customerPhone)}` : ''}</td>
        </tr>
        ${invoice.customerGstin ? `
        <tr>
          <td colspan="2"><strong>Customer GSTIN:</strong> ${escapeHtml(invoice.customerGstin)} ${invoice.placeOfSupply ? `(${escapeHtml(invoice.placeOfSupply)})` : ''}</td>
        </tr>` : ''}
      </table>

      <table class="items-table">
        <thead>
          <tr>
            <th>Item</th>
            <th class="text-right">Qty</th>
            <th class="text-right">Price</th>
            ${isA4 ? `<th class="text-right">Disc</th><th class="text-right">Taxable</th><th class="text-right">GST%</th>` : ''}
            <th class="text-right">Total</th>
          </tr>
        </thead>
        <tbody>
          ${invoice.items.map((it) => `
            <tr>
              <td>
                <div><strong>${escapeHtml([it.name, batchText(it)].filter(Boolean).join(' · '))}</strong></div>
                ${it.hsnSac && invoiceSettings.showHsn ? `<span style="font-size:9px;color:#666;">HSN: ${escapeHtml(it.hsnSac)}</span>` : ''}
              </td>
              <td class="text-right">${escapeHtml(it.quantity)} ${escapeHtml(it.unit)}</td>
              <td class="text-right">${formatPaiseToRupeeString(it.unitPricePaise ?? Math.round(it.unitPrice * 100))}</td>
              ${isA4 ? `
                <td class="text-right">${formatPaiseToRupeeString(it.lineDiscountPaise)}</td>
                <td class="text-right">${formatPaiseToRupeeString(it.taxablePaise)}</td>
                <td class="text-right">${escapeHtml(it.gstRate)}%</td>
              ` : ''}
              <td class="text-right">${formatPaiseToRupeeString(it.lineTotalPaise)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>

      <div class="divider"></div>

      <table class="totals-table">
        <tr>
          <td>Subtotal (Gross)</td>
          <td class="text-right">${formatCurrency(invoice.subtotalGrossPaise)}</td>
        </tr>
        ${invoice.totalDiscountPaise > 0 ? `
        <tr>
          <td>Total Discounts</td>
          <td class="text-right">-${formatCurrency(invoice.totalDiscountPaise)}</td>
        </tr>` : ''}
        <tr>
          <td>Taxable Value</td>
          <td class="text-right">${formatCurrency(invoice.taxableTotalPaise)}</td>
        </tr>
        ${invoice.taxTotalPaise > 0 ? (invoice.isInterState ? `
          <tr>
            <td>IGST</td>
            <td class="text-right">${formatCurrency(invoice.igstTotalPaise)}</td>
          </tr>
        ` : `
          <tr>
            <td>CGST</td>
            <td class="text-right">${formatCurrency(invoice.cgstTotalPaise)}</td>
          </tr>
          <tr>
            <td>SGST</td>
            <td class="text-right">${formatCurrency(invoice.sgstTotalPaise)}</td>
          </tr>
        `) : ''}
        ${invoice.additionalChargesPaise > 0 ? `
        <tr>
          <td>Additional Charges</td>
          <td class="text-right">${formatCurrency(invoice.additionalChargesPaise)}</td>
        </tr>` : ''}
        ${invoice.roundOffPaise !== 0 ? `
        <tr>
          <td>Round Off</td>
          <td class="text-right">${invoice.roundOffPaise > 0 ? '+' : ''}${formatCurrency(invoice.roundOffPaise)}</td>
        </tr>` : ''}
        <tr class="grand-total">
          <td>GRAND TOTAL</td>
          <td class="text-right">${formatCurrency(invoice.grandTotalPaise)}</td>
        </tr>
        <tr>
          <td>Amount Paid</td>
          <td class="text-right">${formatCurrency(invoice.totalPaidPaise)}</td>
        </tr>
        ${invoice.balanceDuePaise > 0 ? `
        <tr style="color: #b91c1c; font-weight: 600;">
          <td>Balance Due</td>
          <td class="text-right">${formatCurrency(invoice.balanceDuePaise)}</td>
        </tr>` : ''}
        ${invoice.changeReturnedPaise > 0 ? `
        <tr>
          <td>Cash Change Returned</td>
          <td class="text-right">${formatCurrency(invoice.changeReturnedPaise)}</td>
        </tr>` : ''}
      </table>

      ${invoice.taxSummary.length > 0 && isA4 ? `
        <div style="margin-top: 10px;">
          <strong>Tax Breakdown Summary:</strong>
          <table class="tax-table">
            <thead>
              <tr>
                <th>GST Rate</th>
                <th>Taxable (₹)</th>
                <th>CGST (₹)</th>
                <th>SGST (₹)</th>
                <th>IGST (₹)</th>
                <th>Total Tax (₹)</th>
              </tr>
            </thead>
            <tbody>
              ${invoice.taxSummary.map((t) => `
                <tr>
                  <td>${t.gstRate}%</td>
                  <td class="text-right">${formatPaiseToRupeeString(t.taxablePaise)}</td>
                  <td class="text-right">${formatPaiseToRupeeString(t.cgstPaise)}</td>
                  <td class="text-right">${formatPaiseToRupeeString(t.sgstPaise)}</td>
                  <td class="text-right">${formatPaiseToRupeeString(t.igstPaise)}</td>
                  <td class="text-right">${formatPaiseToRupeeString(t.totalTaxPaise)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      ` : ''}

      ${invoice.payments.length > 0 ? `
        <div style="font-size: 10px; margin-top: 6px;">
          <strong>Payment Mode(s):</strong> ${invoice.payments.map((p) => `${escapeHtml(p.method.toUpperCase())} (${formatCurrency(p.amountPaise)})`).join(', ')}
        </div>
      ` : ''}

      ${isA4 && invoiceSettings.showBankDetails && business.bankDetails ? `
        <div style="margin-top: 12px; padding: 6px; border: 1px solid #ddd; font-size: 11px;">
          <strong>Bank Details:</strong> Bank: ${escapeHtml(business.bankDetails.bankName)} | A/C: ${escapeHtml(business.bankDetails.accountNumber)} | IFSC: ${escapeHtml(business.bankDetails.ifsc)} ${business.bankDetails.upiId ? `| UPI: ${escapeHtml(business.bankDetails.upiId)}` : ''}
        </div>
      ` : ''}

      ${upiQrDataUrl && invoice.status !== 'cancelled' && invoice.balanceDuePaise > 0 ? `
        <div class="payment-code" style="margin-top: 10px; text-align: center;">
          <img src="${escapeHtml(upiQrDataUrl)}" alt="UPI QR" style="width: ${is58mm ? '88px' : '110px'}; height: ${is58mm ? '88px' : '110px'}; margin: 0 auto; display: block;" />
          <div style="font-size: 9px; color: #444; margin-top: 2px;">Scan &amp; Pay via UPI (${escapeHtml(business.bankDetails?.upiId || '')})</div>
        </div>
      ` : ''}

      <div class="footer">
        <div>${escapeHtml(invoiceSettings.invoiceFooterText || 'Thank you for your business!')}</div>
        ${invoiceSettings.termsAndConditions ? `<div style="font-size: 9px; margin-top: 4px; white-space: pre-line;">${escapeHtml(invoiceSettings.termsAndConditions)}</div>` : ''}
      </div>
    </div>
  `;
}

export async function printReceipt(
  invoice: Invoice,
  business: BusinessProfile,
  invoiceSettings: InvoiceSettings,
  format: 'a4' | '80mm' | '58mm'
): Promise<boolean> {
  const printWindow = window.open('', '_blank', 'width=800,height=900');
  if (!printWindow) return false;

  let upiQrDataUrl: string | undefined;
  if (invoiceSettings.showUpiQr && business.bankDetails?.upiId && invoice.status !== 'cancelled' && invoice.balanceDuePaise > 0) {
    try {
      const uriRes = buildUpiPayUri({
        upiId: business.bankDetails.upiId,
        businessName: business.name,
        invoiceNumber: invoice.invoiceNumber,
        amountPaise: invoice.balanceDuePaise,
      });
      if (uriRes.success) {
        upiQrDataUrl = await generateQrDataUrl(uriRes.uri, { errorCorrectionLevel: 'Q' });
      }
    } catch (err) {
      console.warn('UPI QR generation for receipt skipped:', err);
    }
  }

  const html = generateReceiptHtml(invoice, business, invoiceSettings, format, upiQrDataUrl);
  printWindow.document.open();
  printWindow.document.write(`
    <!DOCTYPE html>
    <html>
      <head>
        <title>Print Invoice ${escapeHtml(invoice.invoiceNumber)}</title>
        <meta charset="utf-8" />
      </head>
      <body>
        ${html}
        <script>
          window.onload = async function() {
            await document.fonts.ready;
            window.onafterprint = () => window.close();
            window.focus();
            window.print();
          };
        </script>
      </body>
    </html>
  `);
  printWindow.document.close();
  return true;
}

export async function printShopQrStandee(business: BusinessProfile): Promise<{ success: boolean; error?: string }> {
  const upiId = business.bankDetails?.upiId?.trim();
  if (!upiId) {
    return { success: false, error: 'Set your UPI ID in Settings > Store Profile first.' };
  }
  const uriRes = buildUpiPayUri({
    upiId,
    businessName: business.name,
  });
  if (!uriRes.success) {
    return { success: false, error: uriRes.error };
  }
  const qrDataUrl = await generateQrDataUrl(uriRes.uri, { width: 320, errorCorrectionLevel: 'H' });
  const w = window.open('', '_blank', 'width=600,height=800');
  if (!w) {
    return { success: false, error: 'Please allow popups to print Shop QR standee.' };
  }
  w.document.open();
  w.document.write(`
    <!doctype html>
    <html>
      <head><title>Shop UPI QR Standee - ${escapeHtml(business.name)}</title><meta charset="utf-8" /></head>
      <body style="font-family: system-ui, -apple-system, sans-serif; display:flex; justify-content:center; align-items:center; min-height:95vh; margin:0; background:#fff;">
        <div style="border: 3px solid #162d24; border-radius: 16px; padding: 28px 36px; text-align: center; max-width: 360px;">
          <div style="font-size: 12px; font-weight: 700; letter-spacing: 1.5px; color: #162d24; text-transform: uppercase;">Scan &amp; Pay via Any UPI App</div>
          <h1 style="margin: 8px 0 4px; font-size: 22px; color: #111;">${escapeHtml(business.name)}</h1>
          ${business.tagline ? `<div style="font-size: 12px; color: #555; margin-bottom: 14px;">${escapeHtml(business.tagline)}</div>` : '<div style="height:10px"></div>'}
          <img src="${escapeHtml(qrDataUrl)}" alt="Shop UPI QR" style="width: 260px; height: 260px; display:block; margin: 0 auto;" />
          <div style="margin-top: 12px; padding: 8px 12px; background: #f4f7f5; border-radius: 8px; font-family: monospace; font-size: 14px; font-weight: 700; color: #162d24;">
            ${upiId}
          </div>
          <div style="margin-top: 10px; font-size: 11px; color: #666;">GPay • PhonePe • Paytm • BHIM</div>
        </div>
        <script>window.onload = function(){ window.focus(); window.print(); };</script>
      </body>
    </html>
  `);
  w.document.close();
  return { success: true };
}

export function printDeliveryChallan(invoice: Invoice, business: BusinessProfile): void {
  const w = window.open('', '_blank', 'width=800,height=900');
  if (!w) {
    alert('Please allow popups to print Delivery Challan.');
    return;
  }
  w.document.open();
  w.document.write(`
    <!doctype html>
    <html>
      <head>
        <title>Delivery Challan - ${escapeHtml(invoice.invoiceNumber)}</title>
        <meta charset="utf-8" />
        <style>
          @page { margin: 12mm; size: A4 portrait; }
            body { font-family: system-ui, -apple-system, sans-serif; color: #111; font-size: 12px; }
          table { width: 100%; border-collapse: collapse; margin-top: 12px; }
          tr { break-inside: avoid; }
          th, td { overflow-wrap: anywhere; border: 1px solid #ccc; padding: 6px 8px; text-align: left; }
          th { background: #f5f5f5; }
        </style>
      </head>
      <body>
        <div style="text-align:center; border-bottom: 2px solid #162d24; padding-bottom: 8px;">
          <h2 style="margin:0;">${escapeHtml(business.name)}</h2>
          <div>${escapeHtml(business.address)} • Ph: ${escapeHtml(business.phone)}</div>
          <h3 style="margin:8px 0 0; letter-spacing:1px;">DELIVERY CHALLAN (NOT A TAX INVOICE)</h3>
        </div>
        <div style="display:flex; justify-content:space-between; margin-top: 10px;">
          <div><strong>To:</strong> ${escapeHtml(invoice.customerName || 'Walk-in Customer')} ${invoice.customerPhone ? `(${escapeHtml(invoice.customerPhone)})` : ''}</div>
          <div><strong>Ref #:</strong> ${escapeHtml(invoice.invoiceNumber)} • <strong>Date:</strong> ${escapeHtml(invoice.date)}</div>
        </div>
        <table>
          <thead>
            <tr><th>#</th><th>Item Description</th><th>HSN/SAC</th><th style="text-align:right">Quantity</th><th>Unit</th></tr>
          </thead>
          <tbody>
            ${invoice.items
              .map(
                (it, idx) => `
              <tr>
                <td>${idx + 1}</td>
                <td>${escapeHtml([it.name, batchText(it)].filter(Boolean).join(' · '))}${it.description ? ` (${escapeHtml(it.description)})` : ''}</td>
                <td>${escapeHtml(it.hsnSac || '-')}</td>
                <td style="text-align:right; font-weight:700;">${escapeHtml(it.quantity)}</td>
                <td>${escapeHtml(it.unit)}</td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>
        <div style="display:flex; justify-content:space-between; margin-top: 40px; font-size: 11px;">
          <div>Receiver's Signature</div>
          <div>Authorized Signatory (${escapeHtml(business.name)})</div>
        </div>
        <script>window.onload = function(){ window.focus(); window.print(); };</script>
      </body>
    </html>
  `);
  w.document.close();
}


