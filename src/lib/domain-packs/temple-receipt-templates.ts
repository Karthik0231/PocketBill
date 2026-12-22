import { escapeHtml } from '@/lib/printing/escape';
import { AppSettings, SevaBooking, TempleDonation } from '@/types/models';
import { formatPaiseToRupeeString } from '@/lib/calculations/money';
import { paiseToWords } from '@/lib/utils/number-to-words';

export function generateSevaReceiptHtml(
  booking: SevaBooking,
  settings: AppSettings,
  format: '80mm' | '58mm' | 'a4' = '80mm'
): string {
  const isA4 = format === 'a4';
  const is58mm = format === '58mm';
  const rupeeStr = formatPaiseToRupeeString(booking.amountPaise);
  const wordsEn = paiseToWords(booking.amountPaise, 'en');
  const wordsKn = paiseToWords(booking.amountPaise, 'kn');

  const namesStr = booking.names && booking.names.length > 0 ? booking.names.join(', ') : booking.devoteeName;

  return `
    <div class="print-container ${format}">
      <style>
        @page {
          margin: ${isA4 ? '12mm' : '2mm'};
          size: ${isA4 ? 'A4 portrait' : 'auto'};
        }
        body {
          overflow-wrap: anywhere;
          box-sizing: border-box;
          max-width: ${format === 'a4' ? 'none' : is58mm ? '48mm' : '72mm'};
          font-family: 'Inter', system-ui, -apple-system, sans-serif;
          color: #111;
          margin: 0;
          padding: ${isA4 ? '20px' : '4px'};
          font-size: ${is58mm ? '10px' : isA4 ? '13px' : '12px'};
          line-height: 1.35;
        }
        .header {
          text-align: center;
          border-bottom: 1px dashed #444;
          padding-bottom: 6px;
          margin-bottom: 6px;
        }
        .temple-name {
          font-size: ${isA4 ? '22px' : is58mm ? '13px' : '16px'};
          font-weight: 800;
          text-transform: uppercase;
          letter-spacing: -0.5px;
        }
        .temple-sub {
          font-size: ${is58mm ? '9px' : '11px'};
          color: #333;
          margin-top: 1px;
        }
        .token-badge {
          display: inline-block;
          font-size: ${is58mm ? '14px' : '18px'};
          font-weight: 800;
          border: 1px solid #111;
          padding: 2px 8px;
          border-radius: 4px;
          margin: 4px 0;
        }
        .section-title {
          font-size: 10px;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.5px;
          color: #555;
          margin-top: 4px;
          border-bottom: 1px solid #eee;
        }
        .row {
          display: flex;
          justify-content: space-between;
          padding: 1.5px 0;
        }
        .label {
          color: #444;
        }
        .val {
          font-weight: 600;
          text-align: right;
        }
        .sankalpa-box {
          margin-top: 6px;
          padding: 5px;
          background: #f9f9f9;
          border: 1px solid #e0e0e0;
          border-radius: 4px;
          font-size: ${is58mm ? '9px' : '11px'};
        }
        .total-box {
          margin-top: 8px;
          border-top: 1px dashed #111;
          border-bottom: 1px dashed #111;
          padding: 4px 0;
          font-weight: 800;
          font-size: ${is58mm ? '12px' : '14px'};
        }
        .words {
          font-size: 10px;
          color: #444;
          margin-top: 4px;
        }
        .footer {
          text-align: center;
          font-size: ${is58mm ? '9px' : '10px'};
          color: #666;
          margin-top: 8px;
          padding-top: 4px;
          border-top: 1px dotted #ccc;
        }
      </style>

      <div class="header">
        <div class="temple-name">${escapeHtml(settings.business.name || 'TEMPLE & CHARITABLE TRUST')}</div>
        <div class="temple-sub">${escapeHtml(settings.business.address || '')}</div>
        ${settings.business.phone ? `<div class="temple-sub">Phone: ${escapeHtml(settings.business.phone)}</div>` : ''}
        <div style="font-weight: bold; margin-top: 4px;">SEVA BOOKING RECEIPT / ಸೇವಾ ರಶೀದಿ</div>
        <div class="token-badge">TOKEN #${escapeHtml(booking.tokenNo)}</div>
      </div>

      <div class="row">
        <span class="label">Receipt No / ರಶೀದಿ ಸಂಖ್ಯೆ:</span>
        <span class="val">${escapeHtml(booking.receiptNo)}</span>
      </div>
      <div class="row">
        <span class="label">Booked Date / ದಿನಾಂಕ:</span>
        <span class="val">${new Date(booking.createdAt).toLocaleDateString('en-IN')}</span>
      </div>
      <div class="row">
        <span class="label">Seva Date / ಪೂಜಾ ದಿನಾಂಕ:</span>
        <span class="val" style="color: #0b6623; font-weight: 800;">${escapeHtml(booking.date)} (${escapeHtml(booking.slot)})</span>
      </div>

      <div class="section-title">Devotee Information / ಭಕ್ತರ ವಿವರ</div>
      <div class="row">
        <span class="label">Devotee Name / ಹೆಸರು:</span>
        <span class="val">${escapeHtml(booking.devoteeName)}</span>
      </div>
      ${booking.devoteePhone ? `
      <div class="row">
        <span class="label">Mobile / ಮೊಬೈಲ್:</span>
        <span class="val">${escapeHtml(booking.devoteePhone)}</span>
      </div>` : ''}
      <div class="row">
        <span class="label">Gothra / ಗೋತ್ರ:</span>
        <span class="val">${escapeHtml(booking.gothra || 'N/A')}</span>
      </div>
      <div class="row">
        <span class="label">Nakshatra / ನಕ್ಷತ್ರ:</span>
        <span class="val">${escapeHtml(booking.nakshatra || 'N/A')}</span>
      </div>
      ${booking.rashi ? `
      <div class="row">
        <span class="label">Rashi / ರಾಶಿ:</span>
        <span class="val">${escapeHtml(booking.rashi)}</span>
      </div>` : ''}

      <div class="section-title">Seva Details / ಸೇವಾ ವಿವರ</div>
      <div class="row" style="font-size: ${is58mm ? '11px' : '13px'}; font-weight: 700;">
        <span>${escapeHtml(booking.sevaName)}</span>
      </div>
      ${booking.sevaNameKn ? `<div style="font-size: 11px; color: #333;">${escapeHtml(booking.sevaNameKn)}</div>` : ''}

      <div class="sankalpa-box">
        <strong>Sankalpa Names / ಸಂಕಲ್ಪ ಹೆಸರುಗಳು:</strong><br/>
        ${escapeHtml(namesStr)}<br/>
        <strong>Sankalpa Mantra / ಸಂಕಲ್ಪ:</strong> ${escapeHtml(booking.sankalpa)}
      </div>

      <div class="total-box">
        <div class="row">
          <span>Seva Amount / ಒಟ್ಟು ಮೊತ್ತ:</span>
          <span>Rs. ${rupeeStr}</span>
        </div>
      </div>

      <div class="words">
        <div><strong>In Words:</strong> ${wordsEn}</div>
        <div style="margin-top: 2px;"><strong>ಕನ್ನಡದಲ್ಲಿ:</strong> ${wordsKn}</div>
      </div>

      <div class="footer">
        <div>Prasadam distribution at Counter after Maha Mangalarathi.</div>
        <div>ದಯವಿಟ್ಟು ಈ ರಶೀದಿಯನ್ನು ಪ್ರಸಾದ ಪಡೆಯಲು ಹಾಜರುಪಡಿಸಿ.</div>
        <div style="margin-top: 4px;">Thank you for your devotion & support.</div>
      </div>
    </div>
  `;
}

export function generateSevaSlipHtml(
  booking: SevaBooking,
  settings: AppSettings,
  format: '80mm' | '58mm' = '80mm'
): string {
  const is58mm = format === '58mm';
  const namesStr = booking.names && booking.names.length > 0 ? booking.names.join(', ') : booking.devoteeName;

  return `
    <div class="print-container ${format}">
      <style>
        @page {
          margin: 2mm;
          size: auto;
        }
        body {
          overflow-wrap: anywhere;
          box-sizing: border-box;
          max-width: ${is58mm ? '48mm' : '72mm'};
          font-family: 'Inter', system-ui, -apple-system, sans-serif;
          color: #000;
          padding: 4px;
          font-size: ${is58mm ? '10px' : '12px'};
          line-height: 1.3;
        }
        .header {
          text-align: center;
          border-bottom: 2px solid #000;
          padding-bottom: 4px;
          margin-bottom: 4px;
        }
        .token {
          font-size: 26px;
          font-weight: 900;
          text-align: center;
          margin: 4px 0;
          border: 2px solid #000;
          padding: 4px;
          border-radius: 4px;
        }
        .row {
          display: flex;
          justify-content: space-between;
          padding: 2px 0;
        }
        .box {
          border: 1px solid #444;
          padding: 4px;
          margin-top: 4px;
          border-radius: 3px;
        }
      </style>

      <div class="header">
        <div style="font-weight: 700; font-size: 14px;">${escapeHtml(settings.business.name || 'TEMPLE TRUST')}</div>
        <div style="font-size: 11px; font-weight: bold;">ARCHAKA / PRIEST SEVA SLIP (ಪೂಜಾ ಚೀಟಿ)</div>
      </div>

      <div class="token">TOKEN #${escapeHtml(booking.tokenNo)}</div>

      <div class="row">
        <span><strong>Seva Date:</strong> ${escapeHtml(booking.date)}</span>
        <span><strong>Slot:</strong> ${escapeHtml(booking.slot)}</span>
      </div>

      <div class="box">
        <div style="font-size: 13px; font-weight: 800;">${escapeHtml(booking.sevaName)}</div>
        ${booking.sevaNameKn ? `<div style="font-weight: 600;">${escapeHtml(booking.sevaNameKn)}</div>` : ''}
      </div>

      <div style="margin-top: 4px;">
        <div><strong>Devotee:</strong> ${escapeHtml(booking.devoteeName)}</div>
        <div><strong>Gothra:</strong> ${escapeHtml(booking.gothra || 'N/A')} | <strong>Nakshatra:</strong> ${escapeHtml(booking.nakshatra || 'N/A')}</div>
        ${booking.rashi ? `<div><strong>Rashi:</strong> ${escapeHtml(booking.rashi)}</div>` : ''}
      </div>

      <div class="box" style="margin-top: 6px;">
        <strong>Sankalpa Names:</strong><br/>
        ${escapeHtml(namesStr)}
      </div>

      <div style="text-align: center; font-size: 9px; margin-top: 8px;">
        Receipt: ${escapeHtml(booking.receiptNo)} | Retain this slip with Pooja Thali
      </div>
    </div>
  `;
}

export function generateDonationReceiptHtml(
  donation: TempleDonation,
  settings: AppSettings,
  format: '80mm' | '58mm' | 'a4' = '80mm'
): string {
  const isA4 = format === 'a4';
  const is58mm = format === '58mm';
  const rupeeStr = formatPaiseToRupeeString(donation.amountPaise);
  const wordsEn = paiseToWords(donation.amountPaise, 'en');
  const wordsKn = paiseToWords(donation.amountPaise, 'kn');

  const reg80g = settings.business.registration80G?.trim();
  const verifiedFields = donation.is80GEligible && reg80g && settings.business.trustPan;

  return `
    <div class="print-container ${format}">
      <style>
        @page {
          margin: ${isA4 ? '12mm' : '2mm'};
          size: ${isA4 ? 'A4 portrait' : 'auto'};
        }
        body {
          overflow-wrap: anywhere;
          box-sizing: border-box;
          max-width: ${format === 'a4' ? 'none' : is58mm ? '48mm' : '72mm'};
          font-family: 'Inter', system-ui, -apple-system, sans-serif;
          color: #111;
          padding: ${isA4 ? '24px' : '4px'};
          font-size: ${is58mm ? '10px' : isA4 ? '13px' : '12px'};
          line-height: 1.4;
        }
        .header {
          text-align: center;
          border-bottom: 2px solid #28453d;
          padding-bottom: 8px;
          margin-bottom: 8px;
        }
        .title {
          font-size: ${isA4 ? '20px' : '15px'};
          font-weight: 800;
          text-transform: uppercase;
        }
        .badge-80g {
          font-weight: 700;
          font-size: 11px;
          margin: 4px 0;
          color: #1a4d2e;
        }
        .row {
          display: flex;
          justify-content: space-between;
          padding: 2px 0;
        }
        .box {
          border: 1px solid #ccc;
          padding: 6px;
          margin: 6px 0;
          border-radius: 4px;
        }
        .legal-note {
          font-size: 9px;
          color: #666;
          border-top: 1px dashed #999;
          margin-top: 8px;
          padding-top: 4px;
          text-align: center;
        }
      </style>

      <div class="header">
        <div class="title">${escapeHtml(settings.business.name || 'CHARITABLE TRUST')}</div>
        <div style="font-size: 11px;">${escapeHtml(settings.business.address || '')}</div>
        <div class="badge-80g">DONATION RECEIPT ${verifiedFields ? "· 80G" : ""} / ದಾನ ರಶೀದಿ</div>
        ${verifiedFields ? `<div style="font-size: 10px;">80G URN: ${escapeHtml(reg80g)} · PAN: ${escapeHtml(settings.business.trustPan)}</div>` : ''}
      </div>

      <div class="row">
        <span><strong>Receipt No:</strong> ${escapeHtml(donation.receiptNumber)}</span>
        <span><strong>Date:</strong> ${escapeHtml(donation.date)}</span>
      </div>

      <div class="box">
        <div class="row">
          <span>Received with thanks from:</span>
          <span style="font-weight: 700;">${escapeHtml(donation.devoteeName)}</span>
        </div>
        ${donation.panNumber ? `
        <div class="row">
          <span>Donor PAN:</span>
          <span style="font-weight: 700;">${escapeHtml(donation.panNumber)}</span>
        </div>` : ''}
        ${donation.devoteePhone ? `
        <div class="row">
          <span>Mobile Number:</span>
          <span>${escapeHtml(donation.devoteePhone)}</span>
        </div>` : ''}
        ${donation.devoteeAddress ? `
        <div class="row">
          <span>Address:</span>
          <span>${escapeHtml(donation.devoteeAddress)}</span>
        </div>` : ''}
        <div class="row">
          <span>Donation Purpose / Head:</span>
          <span style="font-weight: 700; text-transform: capitalize;">${donation.head.replace('_', ' ')} ${donation.headCustomName ? `(${escapeHtml(donation.headCustomName)})` : ''}</span>
        </div>
        ${donation.inKindDetails ? `
        <div class="row">
          <span>In-Kind Particulars:</span>
          <span>${escapeHtml(donation.inKindDetails)}</span>
        </div>` : ''}
      </div>

      <div class="row" style="font-size: 15px; font-weight: 800; border-top: 1px dashed #000; border-bottom: 1px dashed #000; padding: 4px 0;">
        <span>Amount Received:</span>
        <span>Rs. ${rupeeStr}</span>
      </div>

      <div style="font-size: 10px; margin-top: 4px;">
        <div><strong>In Words:</strong> ${wordsEn}</div>
        <div style="margin-top: 2px;"><strong>ಕನ್ನಡದಲ್ಲಿ:</strong> ${wordsKn}</div>
      </div>

      <div style="margin-top: 14px; display: flex; justify-content: space-between; align-items: flex-end;">
        <div style="font-size: 10px;">Mode: ${donation.paymentMethod.toUpperCase()} ${donation.paymentReference ? `(Ref: ${escapeHtml(donation.paymentReference)})` : ''}</div>
        <div style="text-align: right; font-size: 11px;">
          <div>_______________________</div>
          <div>Authorized Trustee / Signatory</div>
        </div>
      </div>

      <div class="legal-note">
        Please confirm 80G tax exemption details with your Chartered Accountant or statutory tax authority.
      </div>
    </div>
  `;
}

