import type { VoiceId } from '../data/voices';

export type SpeechSpeed = 'normal' | 'slow';
export type SpeechMode = 'word' | 'question' | 'feedback';

export interface SpeakCallbacks {
  mode?: SpeechMode;
  silentAutoplay?: boolean;
  onLoading?: () => void;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (message: string) => void;
}

interface VoiceTuning {
  preferredGender: 'female' | 'male';
  normalRate: number;
  slowRate: number;
  pitch: number;
}

const VOICE_TUNING: Record<VoiceId, VoiceTuning> = {
  female: { preferredGender: 'female', normalRate: 0.92, slowRate: 0.68, pitch: 1.05 },
  male: { preferredGender: 'male', normalRate: 0.9, slowRate: 0.66, pitch: 0.88 },
  boy: { preferredGender: 'male', normalRate: 0.95, slowRate: 0.72, pitch: 1.26 },
  girl: { preferredGender: 'female', normalRate: 0.96, slowRate: 0.72, pitch: 1.3 },
  elderly: { preferredGender: 'male', normalRate: 0.78, slowRate: 0.6, pitch: 0.82 },
};

const FEMALE_VOICE_HINTS = [
  'samantha',
  'karen',
  'moira',
  'tessa',
  'victoria',
  'allison',
  'ava',
  'susan',
  'zira',
  'aria',
  'jenny',
  'sonia',
  'emma',
  'joanna',
  'salli',
  'google us english',
  'female',
];

const MALE_VOICE_HINTS = [
  'alex',
  'daniel',
  'fred',
  'aaron',
  'arthur',
  'david',
  'mark',
  'guy',
  'christopher',
  'matthew',
  'google uk english male',
  'male',
];

let activeToken = 0;
// Keep a strong reference so mobile Chrome/Safari GC does not drop onend events.
let activeUtterance: SpeechSynthesisUtterance | null = null;
let fallbackEndTimer: number | null = null;
let sharedAudioContext: AudioContext | null = null;
let cachedVoices: SpeechSynthesisVoice[] = [];
let voicesListenerAttached = false;

function getSynth(): SpeechSynthesis | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return null;
  }
  return window.speechSynthesis;
}

function clearFallbackTimer(): void {
  if (fallbackEndTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(fallbackEndTimer);
    fallbackEndTimer = null;
  }
}

export function isSpeechSupported(): boolean {
  return getSynth() !== null;
}

function refreshVoices(): SpeechSynthesisVoice[] {
  const synth = getSynth();
  if (!synth) return [];
  try {
    const list = synth.getVoices();
    if (list && list.length > 0) {
      cachedVoices = list;
    }
  } catch {
    // Some mobile browsers throw briefly while voices load
  }
  return cachedVoices;
}

export function initSpeechVoices(): void {
  const synth = getSynth();
  if (!synth) return;
  refreshVoices();

  if (!voicesListenerAttached) {
    voicesListenerAttached = true;
    const onVoicesChanged = () => {
      refreshVoices();
    };
    if (typeof synth.addEventListener === 'function') {
      synth.addEventListener('voiceschanged', onVoicesChanged);
    } else {
      synth.onvoiceschanged = onVoicesChanged;
    }
  }
}

function pickVoiceForLang(
  lang: 'en-US' | 'id-ID',
  preferredGender: 'female' | 'male'
): SpeechSynthesisVoice | null {
  const voices = refreshVoices();
  if (!voices.length) return null;

  const targetLower = lang.toLowerCase();
  const baseLang = targetLower.split('-')[0];

  const exactMatches = voices.filter((v) => v.lang.toLowerCase() === targetLower);
  const prefixMatches = voices.filter((v) =>
    v.lang.toLowerCase().startsWith(`${baseLang}-`) || v.lang.toLowerCase() === baseLang
  );
  const pool = exactMatches.length > 0 ? exactMatches : prefixMatches;

  if (!pool.length) return null;

  if (lang === 'en-US') {
    const hints =
      preferredGender === 'female' ? FEMALE_VOICE_HINTS : MALE_VOICE_HINTS;
    for (const hint of hints) {
      const match = pool.find((voice) => voice.name.toLowerCase().includes(hint));
      if (match) return match;
    }
    const natural = pool.find((voice) =>
      /natural|neural|enhanced|premium|siri/i.test(voice.name)
    );
    if (natural) return natural;
  }

  return pool[0];
}

export function unlockAudioPlayback(): void {
  initSpeechVoices();
  const ctx = getAudioContext();
  if (ctx && ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  const synth = getSynth();
  if (synth && synth.paused) {
    try {
      synth.resume();
    } catch {
      // Ignore mobile resume edge cases
    }
  }
}

export function stopSpeech(): void {
  activeToken += 1;
  clearFallbackTimer();
  activeUtterance = null;

  const synth = getSynth();
  if (!synth) return;
  try {
    if (synth.speaking || synth.pending) {
      synth.cancel();
    }
  } catch {
    // Ignore browser speech cancel edge cases
  }
}

export interface SpeakTextOptions extends SpeakCallbacks {
  lang?: 'en-US' | 'id-ID';
  voiceId?: VoiceId;
  speed?: SpeechSpeed;
}

/**
 * Single reusable native browser speech synthesis function used across
 * all 80 questions, all 320 answer buttons, previews, feedback, and reviews.
 */
export function speakText(text: string, options: SpeakTextOptions = {}): void {
  const cleanText = text.trim();
  if (!cleanText) {
    options.onEnd?.();
    return;
  }

  const synth = getSynth();
  if (!synth) {
    if (!options.silentAutoplay) {
      options.onError?.(
        'Speech audio is not supported in this browser. Please try Chrome, Safari, or Edge.'
      );
    } else {
      options.onEnd?.();
    }
    return;
  }

  const lang: 'en-US' | 'id-ID' = options.lang ?? 'en-US';
  const voiceId: VoiceId = options.voiceId ?? 'female';
  const speed: SpeechSpeed = options.speed ?? 'normal';
  const tuning = VOICE_TUNING[voiceId] ?? VOICE_TUNING.female;

  // Cancel any previous speech cleanly to prevent overlapping sounds
  activeToken += 1;
  clearFallbackTimer();
  activeUtterance = null;
  const token = activeToken;

  try {
    if (synth.speaking || synth.pending) {
      synth.cancel();
    }
    if (synth.paused) {
      synth.resume();
    }
  } catch {
    // Continue safely
  }

  const utterance = new SpeechSynthesisUtterance(cleanText);
  utterance.lang = lang;

  const selectedVoice = pickVoiceForLang(lang, tuning.preferredGender);
  if (selectedVoice) {
    utterance.voice = selectedVoice;
  }

  utterance.rate = speed === 'slow' ? tuning.slowRate : tuning.normalRate;
  utterance.pitch = lang === 'id-ID' ? 1.0 : tuning.pitch;
  utterance.volume = 1;

  activeUtterance = utterance;

  const finishSafely = () => {
    clearFallbackTimer();
    if (token === activeToken) {
      activeUtterance = null;
      options.onEnd?.();
    }
  };

  utterance.onstart = () => {
    if (token === activeToken) {
      options.onStart?.();
    }
  };

  utterance.onend = () => {
    finishSafely();
  };

  utterance.onerror = (event) => {
    clearFallbackTimer();
    if (token !== activeToken) return;
    activeUtterance = null;
    const errCode = (event as SpeechSynthesisErrorEvent | undefined)?.error;
    // 'canceled' and 'interrupted' happen normally when tapping another speaker
    if (errCode === 'canceled' || errCode === 'interrupted') {
      options.onEnd?.();
      return;
    }
    if (options.silentAutoplay && errCode === 'not-allowed') {
      options.onEnd?.();
      return;
    }
    options.onError?.(
      'Unable to play audio on this device. Check that your device volume is turned up.'
    );
  };

  // Call synchronously inside the user gesture stack for mobile Safari/Chrome
  try {
    options.onStart?.();
    synth.speak(utterance);

    // Ensure button never gets stuck in "Playing..." if a mobile browser drops onend
    const estimatedMs = Math.min(10000, Math.max(1800, cleanText.length * 140));
    fallbackEndTimer = window.setTimeout(() => {
      if (token === activeToken && !synth.speaking) {
        finishSafely();
      }
    }, estimatedMs);
  } catch {
    activeUtterance = null;
    clearFallbackTimer();
    if (!options.silentAutoplay) {
      options.onError?.('Tap the speaker button again to hear the pronunciation.');
    } else {
      options.onEnd?.();
    }
  }
}

/**
 * Pronounces any English vocabulary word or English sentence using en-US speech.
 */
export function speakEnglish(
  text: string,
  voiceId: VoiceId,
  speed: SpeechSpeed = 'normal',
  callbacks: SpeakCallbacks = {}
): void {
  speakText(text, {
    ...callbacks,
    lang: 'en-US',
    voiceId,
    speed,
  });
}

/**
 * Pronounces an Indonesian vocabulary question using id-ID speech.
 */
export function speakIndonesianQuestion(
  indonesianWord: string,
  voiceId: VoiceId,
  speed: SpeechSpeed = 'normal',
  callbacks: SpeakCallbacks = {}
): void {
  speakText(indonesianWord, {
    ...callbacks,
    lang: 'id-ID',
    voiceId,
    speed,
  });
}

// No-op kept for API cleanliness (native browser speech requires zero prefetching).
export function prefetchVoiceover(
  _text: string,
  _voiceId: VoiceId,
  _speed: SpeechSpeed,
  _mode: SpeechMode = 'word'
): void {
  initSpeechVoices();
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioContext) {
    sharedAudioContext = new AudioCtx();
  }
  return sharedAudioContext;
}

export function playFeedbackTone(kind: 'correct' | 'incorrect'): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }

  const now = ctx.currentTime;
  const notes =
    kind === 'correct'
      ? [
          { freq: 523.25, start: 0, duration: 0.14 },
          { freq: 659.25, start: 0.1, duration: 0.22 },
        ]
      : [
          { freq: 349.23, start: 0, duration: 0.15 },
          { freq: 293.66, start: 0.12, duration: 0.2 },
        ];

  notes.forEach(({ freq, start, duration }) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now + start);
    gain.gain.setValueAtTime(0.001, now + start);
    gain.gain.exponentialRampToValueAtTime(0.09, now + start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + start + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + start);
    osc.stop(now + start + duration + 0.02);
  });
}
