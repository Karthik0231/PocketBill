// Web Audio API synthesized audio cues (zero external asset requests, works 100% offline)

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  freqStart: number,
  freqEnd: number | null,
  duration: number,
  volume: number,
  type: OscillatorType = 'sine',
  delay = 0
): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== null) {
      osc.frequency.exponentialRampToValueAtTime(freqEnd, now + duration);
    }
    gain.gain.setValueAtTime(Math.max(0.001, volume), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  } catch {
    // Ignore audio permission or playback issues
  }
}

export function playSuccessChime(enabled = true): void {
  if (!enabled) return;
  playTone(587.33, 880, 0.35, 0.12, 'sine', 0);
}

export function playBeep(enabled = true): void {
  if (!enabled) return;
  playTone(987.77, null, 0.08, 0.08, 'triangle', 0);
}

/** Crisp retail pop when an item is added to cart */
export function playCartAdd(enabled = true): void {
  if (!enabled) return;
  playTone(520, 740, 0.065, 0.07, 'sine', 0);
}

/** Soft descending tick when an item is removed or decremented */
export function playCartRemove(enabled = true): void {
  if (!enabled) return;
  playTone(420, 260, 0.07, 0.06, 'triangle', 0);
}

/** Classic sharp barcode scanner chirp */
export function playBarcodeScan(enabled = true): void {
  if (!enabled) return;
  playTone(1760, 2093, 0.06, 0.09, 'square', 0);
}

/** Warm rising register chime for completed payment */
export function playPaymentSuccess(enabled = true): void {
  if (!enabled) return;
  playTone(523.25, null, 0.14, 0.09, 'sine', 0); // C5
  playTone(659.25, null, 0.14, 0.09, 'sine', 0.07); // E5
  playTone(783.99, null, 0.16, 0.1, 'sine', 0.14); // G5
  playTone(1046.5, null, 0.32, 0.11, 'sine', 0.21); // C6
}

/** Crisp mechanical latch cue mimicking a cash drawer open */
export function playCashDrawer(enabled = true): void {
  if (!enabled) return;
  playTone(180, 90, 0.06, 0.12, 'triangle', 0);
  playTone(1320, 1480, 0.12, 0.06, 'sine', 0.03);
}

/** Subtle muted double-buzz for validation or scan errors */
export function playErrorBeep(enabled = true): void {
  if (!enabled) return;
  playTone(220, 180, 0.09, 0.08, 'sawtooth', 0);
  playTone(190, 150, 0.11, 0.08, 'sawtooth', 0.12);
}

/** Soft descending chime when parking/holding a bill */
export function playHoldBill(enabled = true): void {
  if (!enabled) return;
  playTone(660, 440, 0.14, 0.07, 'sine', 0);
}

/** Ultra-light tactile tick for tab switches and navigation */
export function playUiTick(enabled = true): void {
  if (!enabled) return;
  playTone(880, 620, 0.03, 0.03, 'sine', 0);
}
