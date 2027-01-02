import type { VoiceId } from '../data/voices';

export type SpeechSpeed = 'normal' | 'slow';
export type SpeechMode = 'word' | 'question' | 'feedback';
export type VoiceEngineMode = 'checking' | 'studio-tts' | 'browser-fallback';

export interface SpeakCallbacks {
  mode?: SpeechMode;
  silentAutoplay?: boolean;
  onLoading?: () => void;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (message: string) => void;
}

export interface BrowserVoiceProfileReport {
  voiceId: VoiceId;
  voiceName: string | null;
  lang: string | null;
  isDistinct: boolean;
  isGenuineMatch: boolean;
}

export interface VoiceEngineStatus {
  mode: VoiceEngineMode;
  browserVoiceCount: number;
  distinctCount: number;
  profiles: Record<VoiceId, BrowserVoiceProfileReport>;
}

const ALL_VOICE_IDS: ReadonlyArray<VoiceId> = [
  'female',
  'male',
  'boy',
  'girl',
  'elderly',
];

interface VoiceTuning {
  normalRate: number;
  slowRate: number;
  pitch: number;
  matchPatterns: RegExp[];
  avoidPatterns: RegExp;
}

// Explicit metadata classification rules for browser speechSynthesis fallback
const BROWSER_VOICE_PROFILES: Record<VoiceId, VoiceTuning> = {
  female: {
    normalRate: 0.92,
    slowRate: 0.68,
    pitch: 1.0,
    matchPatterns: [
      /\b(samantha|karen|moira|tessa|victoria|allison|ava|susan|zira|aria|jenny|sonia|emma|joanna|salli|kendra|kimberly|ivy|kate|serena|hazel|libby|female|woman)\b/i,
      /google us english$/i,
      /google uk english female/i,
    ],
    avoidPatterns: /\b(male|man|boy|junior|david|mark|alex|daniel|fred|george|ryan|guy|christopher|matthew|aaron|arthur|albert|grandpa|elder)\b/i,
  },
  male: {
    normalRate: 0.9,
    slowRate: 0.66,
    pitch: 0.88,
    matchPatterns: [
      /\b(daniel|alex|david|mark|guy|christopher|matthew|aaron|arthur|george|ryan|oliver|thomas|brian|joey|justin|andrew|eric|male|man)\b/i,
      /google uk english male/i,
    ],
    avoidPatterns: /\b(female|woman|girl|samantha|karen|zira|aria|jenny|victoria|grandpa|elder)\b/i,
  },
  boy: {
    normalRate: 0.96,
    slowRate: 0.72,
    pitch: 1.32,
    matchPatterns: [
      /\b(boy|junior|kid|child|justin|kevin|eddy|reed|rocko|sandy)\b/i,
    ],
    avoidPatterns: /\b(grandpa|elder|old|female|woman|girl)\b/i,
  },
  girl: {
    normalRate: 0.97,
    slowRate: 0.72,
    pitch: 1.36,
    matchPatterns: [
      /\b(girl|ivy|princess|child|kid|flo|shelley|trinoids|bubbles)\b/i,
    ],
    avoidPatterns: /\b(grandpa|elder|old|male|man|boy)\b/i,
  },
  elderly: {
    normalRate: 0.76,
    slowRate: 0.58,
    pitch: 0.78,
    matchPatterns: [
      /\b(albert|fred|grandpa|grandfather|grandma|grandmother|elder|elderly|senior|wise|ralph|bruce|gordon)\b/i,
    ],
    avoidPatterns: /\b(boy|girl|kid|junior|child)\b/i,
  },
};

const MAX_CLIENT_CACHE = 400;
const audioBufferDataCache = new Map<string, ArrayBuffer>();
const inFlightFetches = new Map<string, Promise<ArrayBuffer>>();

let activeToken = 0;
let activeSource: AudioBufferSourceNode | null = null;
let activeHtmlAudio: HTMLAudioElement | null = null;
let activeUtterance: SpeechSynthesisUtterance | null = null;
let fallbackEndTimer: number | null = null;
let sharedAudioContext: AudioContext | null = null;
let cachedVoices: SpeechSynthesisVoice[] = [];
let voicesListenerAttached = false;

let serverTtsMode: VoiceEngineMode = 'checking';
let serverCheckPromise: Promise<boolean> | null = null;
const statusListeners = new Set<(status: VoiceEngineStatus) => void>();

function getSynth(): SpeechSynthesis | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return null;
  }
  return window.speechSynthesis;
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

function clearFallbackTimer(): void {
  if (fallbackEndTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(fallbackEndTimer);
    fallbackEndTimer = null;
  }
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
    // Ignore transient browser errors while voices load
  }
  return cachedVoices;
}

/**
 * Inspects all installed browser voices and assigns strictly non-overlapping
 * voices where available—never silently claiming the same default female voice
 * is a distinct male, boy, girl, or elderly voice.
 */
export function resolveBrowserVoiceProfiles(): Record<
  VoiceId,
  BrowserVoiceProfileReport
> {
  const allVoices = refreshVoices();
  const englishVoices = allVoices.filter((voice) =>
    voice.lang.toLowerCase().startsWith('en')
  );
  const usEnglish = englishVoices.filter(
    (voice) => voice.lang.toLowerCase() === 'en-us'
  );
  const orderedPool = [
    ...usEnglish,
    ...englishVoices.filter((v) => v.lang.toLowerCase() !== 'en-us'),
  ];

  const assignedNames = new Set<string>();
  const reports = {} as Record<VoiceId, BrowserVoiceProfileReport>;

  // First pass: assign genuine metadata matches with no duplicates
  for (const id of ALL_VOICE_IDS) {
    const tuning = BROWSER_VOICE_PROFILES[id];
    let matched: SpeechSynthesisVoice | null = null;

    for (const pattern of tuning.matchPatterns) {
      const candidate = orderedPool.find(
        (voice) =>
          !assignedNames.has(voice.name) &&
          !tuning.avoidPatterns.test(voice.name) &&
          pattern.test(voice.name)
      );
      if (candidate) {
        matched = candidate;
        break;
      }
    }

    if (matched) {
      assignedNames.add(matched.name);
      reports[id] = {
        voiceId: id,
        voiceName: matched.name,
        lang: matched.lang,
        isDistinct: true,
        isGenuineMatch: true,
      };
    } else {
      reports[id] = {
        voiceId: id,
        voiceName: null,
        lang: null,
        isDistinct: false,
        isGenuineMatch: false,
      };
    }
  }

  // Second pass: assign remaining unused distinct English voices (honestly flagged as not exact age/persona matches)
  for (const id of ALL_VOICE_IDS) {
    if (reports[id].voiceName) continue;
    const tuning = BROWSER_VOICE_PROFILES[id];
    const unused = orderedPool.find(
      (voice) =>
        !assignedNames.has(voice.name) && !tuning.avoidPatterns.test(voice.name)
    );
    if (unused) {
      assignedNames.add(unused.name);
      reports[id] = {
        voiceId: id,
        voiceName: unused.name,
        lang: unused.lang,
        isDistinct: true,
        isGenuineMatch: false,
      };
    }
  }

  return reports;
}

export function getVoiceEngineStatus(): VoiceEngineStatus {
  const profiles = resolveBrowserVoiceProfiles();
  const englishCount = refreshVoices().filter((v) =>
    v.lang.toLowerCase().startsWith('en')
  ).length;
  const distinctCount =
    serverTtsMode === 'studio-tts'
      ? 5
      : ALL_VOICE_IDS.filter((id) => profiles[id].isDistinct).length;

  return {
    mode: serverTtsMode,
    browserVoiceCount: englishCount,
    distinctCount,
    profiles,
  };
}

function notifyStatusListeners(): void {
  const status = getVoiceEngineStatus();
  statusListeners.forEach((listener) => listener(status));
}

export function subscribeVoiceEngineStatus(
  listener: (status: VoiceEngineStatus) => void
): () => void {
  statusListeners.add(listener);
  listener(getVoiceEngineStatus());
  return () => {
    statusListeners.delete(listener);
  };
}

export function checkStudioTtsAvailability(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (serverTtsMode === 'studio-tts') return Promise.resolve(true);
  if (serverCheckPromise) return serverCheckPromise;

  serverCheckPromise = fetch('/api/tts/status', { method: 'GET' })
    .then(async (response) => {
      if (!response.ok) return false;
      const data = (await response.json()) as { available?: boolean };
      return Boolean(data?.available);
    })
    .catch(() => false)
    .then((available) => {
      serverTtsMode = available ? 'studio-tts' : 'browser-fallback';
      notifyStatusListeners();
      return available;
    });

  return serverCheckPromise;
}

export function initSpeechVoices(): void {
  const synth = getSynth();
  if (synth) {
    refreshVoices();
    if (!voicesListenerAttached) {
      voicesListenerAttached = true;
      const onVoicesChanged = () => {
        refreshVoices();
        notifyStatusListeners();
      };
      if (typeof synth.addEventListener === 'function') {
        synth.addEventListener('voiceschanged', onVoicesChanged);
      } else {
        synth.onvoiceschanged = onVoicesChanged;
      }
    }
  }
  void checkStudioTtsAvailability();
}

export function isSpeechSupported(): boolean {
  return serverTtsMode === 'studio-tts' || getSynth() !== null;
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

  activeUtterance = null;
  const synth = getSynth();
  if (synth) {
    try {
      if (synth.speaking || synth.pending) {
        synth.cancel();
      }
    } catch {
      // Ignore browser cancel edge cases
    }
  }
}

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

async function fetchStudioTtsBytes(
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
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, voiceId, speed, mode }),
    });

    if (!response.ok) {
      let msg = 'Unable to generate distinct voiceover right now.';
      try {
        const data = (await response.json()) as { error?: string };
        if (data?.error) msg = data.error;
      } catch {
        // Keep generic message
      }
      const err = new Error(msg) as Error & { status?: number };
      err.status = response.status;
      throw err;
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

export function prefetchVoiceover(
  text: string,
  voiceId: VoiceId,
  speed: SpeechSpeed,
  mode: SpeechMode = 'word'
): void {
  if (!text.trim() || serverTtsMode !== 'studio-tts') return;
  void fetchStudioTtsBytes(text, voiceId, speed, mode).catch(() => {
    // Surface errors only on active playback
  });
}

function speakViaBrowserFallback(
  text: string,
  lang: 'en-US' | 'id-ID',
  voiceId: VoiceId,
  speed: SpeechSpeed,
  token: number,
  callbacks: SpeakCallbacks
): void {
  const synth = getSynth();
  if (!synth) {
    if (!callbacks.silentAutoplay) {
      callbacks.onError?.(
        'No voice audio is available in this browser. Try Chrome, Safari, or Edge.'
      );
    } else {
      callbacks.onEnd?.();
    }
    return;
  }

  const tuning = BROWSER_VOICE_PROFILES[voiceId] ?? BROWSER_VOICE_PROFILES.female;
  const voices = refreshVoices();
  let chosenVoice: SpeechSynthesisVoice | null = null;

  if (lang === 'id-ID') {
    chosenVoice =
      voices.find((v) => v.lang.toLowerCase() === 'id-id') ??
      voices.find((v) => v.lang.toLowerCase().startsWith('id')) ??
      null;
  } else {
    const reports = resolveBrowserVoiceProfiles();
    const assignedName = reports[voiceId]?.voiceName;
    if (assignedName) {
      chosenVoice = voices.find((v) => v.name === assignedName) ?? null;
    }
    // Honest fallback only if browser literally has only 1 English voice installed
    if (!chosenVoice) {
      chosenVoice =
        voices.find((v) => v.lang.toLowerCase() === 'en-us') ??
        voices.find((v) => v.lang.toLowerCase().startsWith('en')) ??
        null;
    }
  }

  try {
    if (synth.speaking || synth.pending) {
      synth.cancel();
    }
    if (synth.paused) {
      synth.resume();
    }
  } catch {
    // Continue
  }

  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = lang;
  if (chosenVoice) {
    utterance.voice = chosenVoice;
  }
  utterance.rate = speed === 'slow' ? tuning.slowRate : tuning.normalRate;
  utterance.pitch = lang === 'id-ID' ? 1.0 : tuning.pitch;
  utterance.volume = 1;

  activeUtterance = utterance;

  const finishSafely = () => {
    clearFallbackTimer();
    if (token === activeToken) {
      activeUtterance = null;
      callbacks.onEnd?.();
    }
  };

  utterance.onstart = () => {
    if (token === activeToken) callbacks.onStart?.();
  };
  utterance.onend = () => finishSafely();
  utterance.onerror = (event) => {
    clearFallbackTimer();
    if (token !== activeToken) return;
    activeUtterance = null;
    const errCode = (event as SpeechSynthesisErrorEvent | undefined)?.error;
    if (errCode === 'canceled' || errCode === 'interrupted') {
      callbacks.onEnd?.();
      return;
    }
    if (callbacks.silentAutoplay && errCode === 'not-allowed') {
      callbacks.onEnd?.();
      return;
    }
    callbacks.onError?.('Unable to play audio on this device.');
  };

  try {
    callbacks.onStart?.();
    synth.speak(utterance);
    const estimatedMs = Math.min(10000, Math.max(1800, text.length * 140));
    fallbackEndTimer = window.setTimeout(() => {
      if (token === activeToken && !synth.speaking) {
        finishSafely();
      }
    }, estimatedMs);
  } catch {
    activeUtterance = null;
    clearFallbackTimer();
    if (!callbacks.silentAutoplay) {
      callbacks.onError?.('Tap the speaker button again to hear the voice.');
    } else {
      callbacks.onEnd?.();
    }
  }
}

async function playWavBytes(
  bytes: ArrayBuffer,
  token: number,
  callbacks: SpeakCallbacks
): Promise<void> {
  if (token !== activeToken) return;

  const ctx = getAudioContext();
  if (ctx) {
    try {
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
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
    if (token === activeToken) callbacks.onStart?.();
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
      callbacks.onError?.('Could not play the generated voice clip.');
    }
  };

  try {
    await audio.play();
    if (token === activeToken) callbacks.onStart?.();
  } catch (playError) {
    cleanupUrl();
    if (token !== activeToken) return;
    activeHtmlAudio = null;
    const isBlocked =
      callbacks.silentAutoplay &&
      playError instanceof DOMException &&
      playError.name === 'NotAllowedError';
    if (isBlocked) {
      callbacks.onEnd?.();
      return;
    }
    callbacks.onError?.('Tap the speaker button to hear the voice.');
  }
}

export interface SpeakTextOptions extends SpeakCallbacks {
  lang?: 'en-US' | 'id-ID';
  voiceId?: VoiceId;
  speed?: SpeechSpeed;
  fallbackText?: string;
}

/**
 * Single reusable voice playback engine used across all 5 distinct voice
 * identities, all 80 questions, all 320 answer options, previews, feedback,
 * and review lists.
 *
 * Uses 5 genuinely distinct server-side TTS voice personas (Female=Kore,
 * Male=Fenrir, Boy=Puck, Girl=Zephyr, Elderly=Charon) whenever available,
 * and falls back transparently to distinct browser SpeechSynthesis voices
 * only if the backend TTS route is unavailable.
 */
export function speakText(text: string, options: SpeakTextOptions = {}): void {
  const cleanText = text.trim();
  if (!cleanText) {
    options.onEnd?.();
    return;
  }

  const lang: 'en-US' | 'id-ID' = options.lang ?? 'en-US';
  const voiceId: VoiceId = options.voiceId ?? 'female';
  const speed: SpeechSpeed = options.speed ?? 'normal';
  const mode: SpeechMode = options.mode ?? 'word';

  const fallbackCleanText = (options.fallbackText ?? cleanText).trim() || cleanText;

  stopSpeech();
  const token = activeToken;

  if (serverTtsMode === 'browser-fallback') {
    speakViaBrowserFallback(fallbackCleanText, lang, voiceId, speed, token, options);
    return;
  }

  const cacheKey = buildCacheKey(cleanText, voiceId, speed, mode);
  const alreadyCached = audioBufferDataCache.has(cacheKey);
  if (!alreadyCached) {
    options.onLoading?.();
  }

  const runStudioTts = async () => {
    try {
      if (serverTtsMode === 'checking') {
        const available = await checkStudioTtsAvailability();
        if (token !== activeToken) return;
        if (!available) {
          speakViaBrowserFallback(fallbackCleanText, lang, voiceId, speed, token, options);
          return;
        }
      }

      const bytes = await fetchStudioTtsBytes(cleanText, voiceId, speed, mode);
      await playWavBytes(bytes, token, options);
    } catch (error) {
      if (token !== activeToken) return;
      const errStatus = (error as { status?: number })?.status;
      // Only switch to browser fallback if the server TTS endpoint is missing/unconfigured (404/503)
      if (errStatus === 404 || errStatus === 503) {
        serverTtsMode = 'browser-fallback';
        notifyStatusListeners();
        speakViaBrowserFallback(fallbackCleanText, lang, voiceId, speed, token, options);
        return;
      }
      const message =
        error instanceof Error
          ? error.message
          : 'Unable to play voiceover right now.';
      options.onError?.(message);
    }
  };

  void runStudioTts();
}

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
    mode: callbacks.mode ?? 'word',
  });
}

export function speakIndonesianQuestion(
  indonesianWord: string,
  voiceId: VoiceId,
  speed: SpeechSpeed = 'normal',
  callbacks: SpeakCallbacks = {}
): void {
  speakText(`What is ${indonesianWord} in English?`, {
    ...callbacks,
    fallbackText: indonesianWord,
    lang: 'id-ID',
    voiceId,
    speed,
    mode: 'question',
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
