import { PaymentMethod } from '@/types/models';
import { toRupees } from '../calculations/money';

export interface VoiceAnnouncementOptions {
  amountPaise: number;
  paymentMethod: PaymentMethod | 'split';
  businessName?: string;
  language?: string; // 'en-IN' | 'hi-IN'
}

/**
 * Announces payment confirmation using browser's offline Web Speech Synthesis.
 * Emulates the Indian digital soundbox (Paytm / PhonePe soundbox).
 */
export function speakPaymentAnnouncement(options: VoiceAnnouncementOptions): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return false;
  }

  try {
    const { amountPaise, paymentMethod, businessName, language = 'en-IN' } = options;
    const amountRupees = toRupees(amountPaise);

    // Cancel any previous utterances to avoid queuing delay
    window.speechSynthesis.cancel();

    let text = '';
    const isHindi = language.startsWith('hi');

    const methodLabel =
      paymentMethod === 'upi'
        ? 'UPI'
        : paymentMethod === 'cash'
        ? isHindi
          ? 'नकद'
          : 'Cash'
        : paymentMethod === 'card'
        ? isHindi
          ? 'कार्ड'
          : 'Card'
        : isHindi
        ? 'भुगतान'
        : 'Payment';

    if (isHindi) {
      text = `${businessName || 'पॉकेट बिल'} पर ₹${amountRupees} ${methodLabel} प्राप्त हुए`;
    } else {
      text = `Received ₹${amountRupees} via ${methodLabel} on ${businessName || 'PocketBill'}`;
    }

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = language;
    utterance.rate = 1.0;
    utterance.pitch = 1.0;

    // Pick best matching voice if available
    const voices = window.speechSynthesis.getVoices();
    const matchingVoice = voices.find((v) => v.lang === language || v.lang.replace('_', '-') === language);
    if (matchingVoice) {
      utterance.voice = matchingVoice;
    }

    window.speechSynthesis.speak(utterance);
    return true;
  } catch (err) {
    console.warn('Speech synthesis unavailable or blocked:', err);
    return false;
  }
}

