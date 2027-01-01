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

const MAX_CLIENT_CACHE = 320;
const audioBufferDataCache = new Map<string, ArrayBuffer>();
const inFlightFetches = new Map<string, Promise<ArrayBuffer>>();

let activeToken = 0;
let activeSource: AudioBufferSourceNode | null = null;
let activeHtmlAudio: HTMLAudioElement | null = null;
let sharedAudioContext: AudioContext | null = null;

function buildCacheKey(
  text: string,
  voiceId: VoiceId,
  speed: SpeechSpeed,
  mode: SpeechMode
): string {
  return `${voiceId}:${speed}:${mode}:${text.trim().toLowerCase()}`;
}

function cacheAudioBytes(key: string, data: ArrayBuffer): void {
  if (audioBufferDataCache.size >= MAX_CLIENT_CACHE) {
    const oldestKey = audioBufferDataCache.keys().next().value;
    if (oldestKey !== undefined) {
      audioBufferDataCache.delete(oldestKey);
    }
  }
  audioBufferDataCache.set(key, data);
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

// Call synchronously inside click/tap handlers so automatic question reads
// and automatic answer feedback play reliably after async TTS fetches.
export function unlockAudioPlayback(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
}

async function fetchVoiceoverBytes(
  text: string,
  voiceId: VoiceId,
  speed: SpeechSpeed,
  mode: SpeechMode
): Promise<ArrayBuffer> {
  const key = buildCacheKey(text, voiceId, speed, mode);
  const existing = audioBufferDataCache.get(key);
  if (existing) {
    audioBufferDataCache.delete(key);
    audioBufferDataCache.set(key, existing);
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
      body: JSON.stringify({ text, voiceId, speed, mode }),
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

    const bytes = await response.arrayBuffer();
    if (!bytes.byteLength) {
      throw new Error('Empty audio received from voiceover service.');
    }

    cacheAudioBytes(key, bytes);
    return bytes;
  })().finally(() => {
    inFlightFetches.delete(key);
  });

  inFlightFetches.set(key, request);
  return request;
}

export function isVoiceoverCached(
  text: string,
  voiceId: VoiceId,
  speed: SpeechSpeed,
  mode: SpeechMode = 'word'
): boolean {
  return audioBufferDataCache.has(buildCacheKey(text, voiceId, speed, mode));
}

export function prefetchVoiceover(
  text: string,
  voiceId: VoiceId,
  speed: SpeechSpeed,
  mode: SpeechMode = 'word'
): void {
  if (!text.trim()) return;
  void fetchVoiceoverBytes(text, voiceId, speed, mode).catch(() => {
    // Prefetch errors surface cleanly when actually played
  });
}

export function stopSpeech(): void {
  activeToken += 1;
  if (activeSource) {
    try {
      activeSource.onended = null;
      activeSource.stop();
      activeSource.disconnect();
    } catch {
      // Ignore already-stopped source nodes
    }
    activeSource = null;
  }
  if (activeHtmlAudio) {
    try {
      activeHtmlAudio.pause();
      activeHtmlAudio.currentTime = 0;
    } catch {
      // Ignore pause errors
    }
    activeHtmlAudio = null;
  }
}

export function speakEnglish(
  text: string,
  voiceId: VoiceId,
  speed: SpeechSpeed = 'normal',
  callbacks: SpeakCallbacks = {}
): void {
  const mode: SpeechMode = callbacks.mode ?? 'word';
  stopSpeech();
  const token = ++activeToken;
  const cached = isVoiceoverCached(text, voiceId, speed, mode);

  if (!cached) {
    callbacks.onLoading?.();
  }

  void fetchVoiceoverBytes(text, voiceId, speed, mode)
    .then(async (bytes) => {
      if (token !== activeToken) return;

      const ctx = getAudioContext();
      if (ctx) {
        try {
          if (ctx.state === 'suspended') {
            await ctx.resume();
          }
          // slice(0) avoids detaching the cached ArrayBuffer during decodeAudioData
          const decoded = await ctx.decodeAudioData(bytes.slice(0));
          if (token !== activeToken) return;

          const source = ctx.createBufferSource();
          source.buffer = decoded;
          source.connect(ctx.destination);
          activeSource = source;

          source.onended = () => {
            if (token === activeToken) {
              activeSource = null;
              callbacks.onEnd?.();
            }
          };

          callbacks.onStart?.();
          source.start(0);
          return;
        } catch {
          // Fall through to HTMLAudioElement playback
        }
      }

      if (token !== activeToken) return;
      const blob = new Blob([bytes.slice(0)], { type: 'audio/wav' });
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      activeHtmlAudio = audio;

      const cleanupUrl = () => URL.revokeObjectURL(url);

      audio.onplay = () => {
        if (token === activeToken) {
          callbacks.onStart?.();
        }
      };

      audio.onended = () => {
        cleanupUrl();
        if (token === activeToken) {
          activeHtmlAudio = null;
          callbacks.onEnd?.();
        }
      };

      audio.onerror = () => {
        cleanupUrl();
        if (token === activeToken) {
          activeHtmlAudio = null;
          callbacks.onError?.('Could not play the generated audio clip.');
        }
      };

      try {
        await audio.play();
        if (token === activeToken) {
          callbacks.onStart?.();
        }
      } catch (playError) {
        cleanupUrl();
        if (token !== activeToken) return;
        activeHtmlAudio = null;
        const isAutoplayBlocked =
          callbacks.silentAutoplay &&
          playError instanceof DOMException &&
          playError.name === 'NotAllowedError';
        if (isAutoplayBlocked) {
          callbacks.onEnd?.();
          return;
        }
        callbacks.onError?.('Tap the speaker button to hear the audio.');
      }
    })
    .catch((error: unknown) => {
      if (token !== activeToken) return;
      activeSource = null;
      activeHtmlAudio = null;
      const message =
        error instanceof Error
          ? error.message
          : 'Unable to play AI voiceover right now.';
      callbacks.onError?.(message);
    });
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
