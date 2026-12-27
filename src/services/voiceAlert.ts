// Real-Time Voice-Based Call Waiter Alert & Kitchen Sound Engine
// Uses Web Audio API attention chime + Web Speech API natural TTS

const DIGIT_WORDS = ['ZERO', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE'];

export function formatSpokenTableNumber(tableNumber: string): string {
  const clean = String(tableNumber || '').trim().replace(/^T[-_\s]*/i, '');
  if (/^\d+$/.test(clean)) {
    const padded = clean.length === 1 ? `0${clean}` : clean;
    return padded
      .split('')
      .map((d) => DIGIT_WORDS[Number(d)] ?? d)
      .join(' ');
  }
  return clean.toUpperCase();
}

export interface VoiceConfig {
  enabled: boolean;
  volume: number; // 0 to 1
  gender: 'female' | 'male';
  repeatSeconds: number;
}

let audioCtx: AudioContext | null = null;

function ensureAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (Ctx) {
      audioCtx = new Ctx();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    void audioCtx.resume();
  }
  return audioCtx;
}

export function unlockAudioEngine(): boolean {
  const ctx = ensureAudioContext();
  if (ctx) {
    // Play silent micro-pulse to unlock browser audio autoplay
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      gain.gain.value = 0.0001;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.04);
    } catch {
      // ignore unlock error
    }
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.getVoices();
    } catch {
      // ignore
    }
    return true;
  }
  return !!ctx;
}

export function playAttentionChime(volume = 0.9, style: 'waiter' | 'kitchen' = 'waiter'): void {
  const ctx = ensureAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const freqs = style === 'waiter' ? [880, 1174.66, 880] : [587.33, 880];
  freqs.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = style === 'waiter' ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(freq, now + idx * 0.16);
    gain.gain.setValueAtTime(0.001, now + idx * 0.16);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.05, Math.min(1, volume)) * 0.35, now + idx * 0.16 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.16 + 0.28);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + idx * 0.16);
    osc.stop(now + idx * 0.16 + 0.3);
  });
}

function selectPreferredVoice(gender: 'female' | 'male'): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  const englishVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('en'));
  const pool = englishVoices.length ? englishVoices : voices;

  const femaleHints = ['samantha', 'victoria', 'zira', 'karen', 'moira', 'tessa', 'fiona', 'veena', 'female', 'google uk english female', 'google us english'];
  const maleHints = ['daniel', 'david', 'mark', 'alex', 'fred', 'rishi', 'male', 'google uk english male'];

  const hints = gender === 'female' ? femaleHints : maleHints;
  for (const hint of hints) {
    const found = pool.find((v) => v.name.toLowerCase().includes(hint));
    if (found) return found;
  }
  return pool[0];
}

export function speakWaiterCall(
  tableNumber: string,
  callType: 'waiter' | 'bill' | 'water' | 'assistance',
  config: VoiceConfig
): void {
  if (!config.enabled) return;
  playAttentionChime(config.volume, 'waiter');

  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;

  const spokenTable = formatSpokenTableNumber(tableNumber);
  const label =
    callType === 'bill'
      ? 'BILL REQUEST! BILL REQUEST!'
      : callType === 'water'
      ? 'WATER REQUEST! WAITER CALL!'
      : callType === 'assistance'
      ? 'TABLE ASSISTANCE! WAITER CALL!'
      : 'WAITER CALL! WAITER CALL!';

  const phrase = `TABLE NUMBER ${spokenTable}! ${label}`;

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(phrase);
    utterance.volume = Math.max(0.1, Math.min(1, config.volume));
    utterance.rate = 0.92;
    utterance.pitch = config.gender === 'female' ? 1.08 : 0.92;
    const voice = selectPreferredVoice(config.gender);
    if (voice) utterance.voice = voice;

    // Slight delay so the attention chime completes clearly first
    window.setTimeout(() => {
      try {
        window.speechSynthesis.speak(utterance);
      } catch {
        // ignore speech interruption
      }
    }, 420);
  } catch {
    // ignore speech error
  }
}

export function stopAllVoiceAnnouncements(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}
