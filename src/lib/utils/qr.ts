import QRCode from 'qrcode';

export function buildUpiPayUri(params: {
  upiId: string;
  businessName: string;
  amountRupees?: number;
  invoiceNumber?: string;
}): string {
  const { upiId, businessName, amountRupees, invoiceNumber } = params;
  let uri = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(businessName)}&cu=INR`;

  if (amountRupees !== undefined && amountRupees > 0) {
    uri += `&am=${amountRupees.toFixed(2)}`;
  }

  if (invoiceNumber) {
    uri += `&tn=${encodeURIComponent(`Invoice ${invoiceNumber}`)}`;
  }

  return uri;
}

export async function generateQrDataUrl(
  text: string,
  options?: { width?: number; margin?: number; darkColor?: string }
): Promise<string> {
  const width = options?.width || 200;
  const margin = options?.margin ?? 1;
  const darkColor = options?.darkColor || '#162d24';

  return QRCode.toDataURL(text, {
    width,
    margin,
    color: {
      dark: darkColor,
      light: '#ffffff',
    },
    errorCorrectionLevel: 'M',
  });
}
