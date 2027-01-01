import type { VoiceId } from '../data/voices';

export type SpeechSpeed = 'normal' | 'slow';

export interface SpeakCallbacks {
  onLoading?: () => void;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (message: string) => void;
}

const MAX_CLIENT_CACHE = 240;
const audioUrlCache = new Map<string, string>();
const inFlightFetches = new Map<string, Promise<string>>();

let activeToken = 0;
let activeAudio: HTMLAudioElement | null = null;
let sharedAudioContext: AudioContext | null = null;

function buildCacheKey(text: string, voiceId: VoiceId, speed: SpeechSpeed): string {
  return `${voiceId}:${speed}:${text.trim().toLowerCase()}`;
}

function cacheBlobUrl(key: string, url: string): void {
  if (audioUrlCache.size >= MAX_CLIENT_CACHE) {
    const oldestKey = audioUrlCache.keys().next().value;
    if (oldestKey !== undefined) {
      const oldUrl = audioUrlCache.get(oldestKey);
      if (oldUrl) {
        URL.revokeObjectURL(oldUrl);
      }
      audioUrlCache.delete(oldestKey);
    }
  }
  audioUrlCache.set(key, url);
}

async function fetchVoiceoverUrl(
  text: string,
  voiceId: VoiceId,
  speed: SpeechSpeed
): Promise<string> {
  const key = buildCacheKey(text, voiceId, speed);
  const existing = audioUrlCache.get(key);
  if (existing) {
    // Refresh basic LRU ordering
    audioUrlCache.delete(key);
    audioUrlCache.set(key, existing);
    return existing;
  }

  const pending = inFlightFetches.get(key);
  if (pending) return pending;

  const request = (async () => {
    const response = await fetch('/api/tts', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ text, voiceId, speed }),
    });

    if (!response.ok) {
      let errorMessage = 'Unable to play AI voiceover right now.';
      try {
        const data = (await response.json()) as { error?: string };
        if (data?.error) {
          errorMessage = data.error;
        }
      } catch {
        // Keep generic message
      }
      throw new Error(errorMessage);
    }

    const blob = await response.blob();
    if (!blob.size) {
      throw new Error('Empty audio received from voiceover service.');
    }

    const url = URL.createObjectURL(blob);
    cacheBlobUrl(key, url);
    return url;
  })().finally(() => {
    inFlightFetches.delete(key);
  });

  inFlightFetches.set(key, request);
  return request;
}

export function isVoiceoverCached(
  text: string,
  voiceId: VoiceId,
  speed: SpeechSpeed
): boolean {
  return audioUrlCache.has(buildCacheKey(text, voiceId, speed));
}

export function prefetchVoiceover(
  text: string,
  voiceId: VoiceId,
  speed: SpeechSpeed
): void {
  if (!text.trim()) return;
  void fetchVoiceoverUrl(text, voiceId, speed).catch(() => {
    // Prefetch errors surface cleanly when user actually taps to play
  });
}

export function stopSpeech(): void {
  activeToken += 1;
  if (activeAudio) {
    try {
      activeAudio.pause();
      activeAudio.currentTime = 0;
    } catch {
      // Ignore pause errors
    }
    activeAudio = null;
  }
}

export function speakEnglish(
  text: string,
  voiceId: VoiceId,
  speed: SpeechSpeed = 'normal',
  callbacks: SpeakCallbacks = {}
): void {
  stopSpeech();
  const token = ++activeToken;
  const cached = isVoiceoverCached(text, voiceId, speed);

  if (!cached) {
    callbacks.onLoading?.();
  }

  void fetchVoiceoverUrl(text, voiceId, speed)
    .then((url) => {
      if (token !== activeToken) return;

      const audio = new Audio(url);
      activeAudio = audio;

      audio.onplay = () => {
        if (token === activeToken) {
          callbacks.onStart?.();
        }
      };

      audio.onended = () => {
        if (token === activeToken) {
          activeAudio = null;
          callbacks.onEnd?.();
        }
      };

      audio.onerror = () => {
        if (token === activeToken) {
          activeAudio = null;
          callbacks.onError?.('Could not play the generated audio clip.');
        }
      };

      callbacks.onStart?.();
      return audio.play();
    })
    .catch((error: unknown) => {
      if (token !== activeToken) return;
      activeAudio = null;
      const message =
        error instanceof Error
          ? error.message
          : 'Unable to play AI voiceover right now.';
      callbacks.onError?.(message);
    });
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
  if (sharedAudioContext.state === 'suspended') {
    sharedAudioContext.resume().catch(() => {});
  }
  return sharedAudioContext;
}

export function playFeedbackTone(kind: 'correct' | 'incorrect'): void {
  const ctx = getAudioContext();
  if (!ctx) return;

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
