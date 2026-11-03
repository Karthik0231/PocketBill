import { BusinessProfile, Invoice, InvoiceSettings } from '@/types/models';
import { formatCurrency, toRupees } from '../calculations/money';
import { buildUpiPayUri } from '../utils/qr';

export function buildWhatsAppReceiptText(
  invoice: Invoice,
  business: BusinessProfile,
  invoiceSettings?: InvoiceSettings
): string {
  const lineItems = invoice.items
    .map(
      (item, idx) =>
        `${idx + 1}. *${item.name}* (x${item.quantity} ${item.unit}) - ${formatCurrency(item.lineTotalPaise)}`
    )
    .join('\n');

  const paymentModes =
    invoice.payments.length > 0
      ? invoice.payments.map((p) => `${p.method.toUpperCase()} (${formatCurrency(p.amountPaise)})`).join(', ')
      : 'Unpaid';

  const footerText = invoiceSettings?.invoiceFooterText || 'Thank you for your business!';

  let upiSection = '';
  if (invoice.balanceDuePaise > 0 && business.bankDetails?.upiId) {
    const upiRes = buildUpiPayUri({
      upiId: business.bankDetails.upiId.trim(),
      businessName: business.name,
      amountPaise: invoice.balanceDuePaise,
      invoiceNumber: invoice.invoiceNumber,
      note: `Bill #${invoice.invoiceNumber}`,
    });
    if (upiRes.success) {
      upiSection = `\n💳 *Pay Balance Online via UPI:*\n${upiRes.uri}\n━━━━━━━━━━━━━━━━━━`;
    }
  }

  const text = `🧾 *TAX INVOICE* — *${business.name.toUpperCase()}*
${business.tagline ? `_${business.tagline}_\n` : ''}📍 ${business.address}
📞 Phone: ${business.phone}${business.gstin ? `\n🏛 GSTIN: ${business.gstin}` : ''}
━━━━━━━━━━━━━━━━━━
📄 *Invoice No:* #${invoice.invoiceNumber}
📅 *Date:* ${invoice.date} ${invoice.time}
👤 *Billed To:* ${invoice.customerName || 'Walk-in Customer'}
${invoice.customerPhone ? `📱 Customer Ph: ${invoice.customerPhone}\n` : ''}━━━━━━━━━━━━━━━━━━
*ITEMS BILLED:*
${lineItems}
━━━━━━━━━━━━━━━━━━
*Subtotal:* ${formatCurrency(invoice.subtotalGrossPaise)}
${invoice.totalDiscountPaise > 0 ? `*Discount:* -${formatCurrency(invoice.totalDiscountPaise)}\n` : ''}*Tax (GST):* ${formatCurrency(invoice.taxTotalPaise)}
${invoice.roundOffPaise !== 0 ? `*Round Off:* ${invoice.roundOffPaise > 0 ? '+' : ''}${formatCurrency(invoice.roundOffPaise)}\n` : ''}*GRAND TOTAL:* *${formatCurrency(invoice.grandTotalPaise)}*
━━━━━━━━━━━━━━━━━━
*Paid:* ${formatCurrency(invoice.totalPaidPaise)} via ${paymentModes}
${invoice.balanceDuePaise > 0 ? `⚠️ *Balance Due:* ${formatCurrency(invoice.balanceDuePaise)}\n` : ''}${invoice.changeReturnedPaise > 0 ? `🪙 *Change Returned:* ${formatCurrency(invoice.changeReturnedPaise)}\n` : ''}*Status:* ${invoice.status === 'cancelled' ? 'CANCELLED ❌' : invoice.paymentStatus === 'paid' ? 'PAID ✅' : 'PARTIALLY PAID ⏳'}
━━━━━━━━━━━━━━━━━━${upiSection}
${footerText} 🙏`;

  return text;
}

export function getWhatsAppShareUrl(
  invoice: Invoice,
  business: BusinessProfile,
  invoiceSettings?: InvoiceSettings
): string {
  const text = buildWhatsAppReceiptText(invoice, business, invoiceSettings);
  const rawPhone = invoice.customerPhone ? invoice.customerPhone.replace(/\D/g, '') : '';

  // If 10 digit Indian number without country code, prefix 91
  let targetPhone = rawPhone;
  if (targetPhone.length === 10) {
    targetPhone = '91' + targetPhone;
  }

  if (targetPhone) {
    return `https://wa.me/${targetPhone}?text=${encodeURIComponent(text)}`;
  }
  return `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;
}

export function shareInvoiceViaWhatsApp(
  invoice: Invoice,
  business: BusinessProfile,
  invoiceSettings?: InvoiceSettings
): void {
  const url = getWhatsAppShareUrl(invoice, business, invoiceSettings);
  window.open(url, '_blank', 'noopener,noreferrer');
}
