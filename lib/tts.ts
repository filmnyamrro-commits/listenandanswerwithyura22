import { GoogleGenAI } from '@google/genai';

export type VoiceId = 'male' | 'female' | 'boy' | 'girl' | 'elderly';
export type SpeechSpeed = 'normal' | 'slow';
export type SpeechMode = 'word' | 'question' | 'feedback';

export interface VoicePersona {
  baseVoice: 'Fenrir' | 'Kore' | 'Puck' | 'Zephyr' | 'Charon';
  normalStyle: string;
  slowStyle: string;
}

export const VOICE_PERSONAS: Record<VoiceId, VoicePersona> = {
  male: {
    baseVoice: 'Fenrir',
    normalStyle:
      'A 42-year-old adult man with a deep, warm, clearly masculine adult male baritone voice. Steady, friendly, crystal-clear English delivery for children aged 4 to 8.',
    slowStyle:
      'A 42-year-old adult man with a deep, warm, clearly masculine adult male baritone voice speaking very slowly and distinctly for children aged 4 to 8.',
  },
  female: {
    baseVoice: 'Kore',
    normalStyle:
      'A 35-year-old adult woman with a warm, clear, mature adult female voice. Friendly, calm elementary school teacher speaking clearly for children aged 4 to 8.',
    slowStyle:
      'A 35-year-old adult woman with a warm, clear, mature adult female voice speaking very slowly and distinctly for children aged 4 to 8.',
  },
  boy: {
    baseVoice: 'Puck',
    normalStyle:
      'A real 6-year-old little boy child speaking with a genuinely high-pitched, bright, cute, innocent young boy voice. Playful, cheerful child cadence; clearly a young boy child and never an adult man.',
    slowStyle:
      'A real 6-year-old little boy child speaking with a genuinely high-pitched, bright, cute, innocent young boy voice slowly and clearly for friends aged 4 to 8.',
  },
  girl: {
    baseVoice: 'Zephyr',
    normalStyle:
      'A real 5-year-old little girl child speaking with a very high-pitched, sweet, bubbly, adorable young girl voice. Clearly a little girl child, much higher and younger than an adult woman.',
    slowStyle:
      'A real 5-year-old little girl child speaking with a very high-pitched, sweet, bubbly, adorable young girl voice slowly and clearly for friends aged 4 to 8.',
  },
  elderly: {
    baseVoice: 'Charon',
    normalStyle:
      'An 80-year-old elderly grandpa with a soft, warm, gentle, mature, slightly raspy and weathered old grandfather voice. Calm, loving storyteller pace.',
    slowStyle:
      'An 80-year-old elderly grandpa with a soft, warm, gentle, mature, slightly raspy and weathered old grandfather voice speaking very slowly and tenderly.',
  },
};

export const VALID_VOICE_IDS = new Set<string>(Object.keys(VOICE_PERSONAS));
const MAX_CACHE_ENTRIES = 600;
const audioCache = new Map<string, Buffer>();
const inFlightRequests = new Map<string, Promise<Buffer>>();

// Audio TTS requires v1beta (SDK 3.0+ defaults to v1).
let cachedClient: GoogleGenAI | null = null;
let cachedApiKey: string | undefined;

function getAudioAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  if (!cachedClient || cachedApiKey !== apiKey) {
    cachedApiKey = apiKey;
    cachedClient = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedClient;
}

export function getTtsStatus(): {
  available: boolean;
  voices: Array<{ id: string; baseVoice: VoicePersona['baseVoice'] }>;
} {
  return {
    available: Boolean(process.env.GEMINI_API_KEY),
    voices: Object.entries(VOICE_PERSONAS).map(([id, persona]) => ({
      id,
      baseVoice: persona.baseVoice,
    })),
  };
}

function getCachedAudio(key: string): Buffer | undefined {
  const existing = audioCache.get(key);
  if (!existing) return undefined;
  audioCache.delete(key);
  audioCache.set(key, existing);
  return existing;
}

function setCachedAudio(key: string, buffer: Buffer): void {
  if (audioCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = audioCache.keys().next().value;
    if (oldestKey !== undefined) {
      audioCache.delete(oldestKey);
    }
  }
  audioCache.set(key, buffer);
}

export function parseTtsError(error: unknown): { status: number; message: string } {
  const errObj = error as {
    status?: number;
    code?: number;
    message?: string;
    error?: { code?: number; message?: string; status?: string };
  };

  const rawMessage =
    errObj?.error?.message ||
    errObj?.message ||
    'Unable to generate AI voiceover audio.';

  const statusCandidate = Number(errObj?.status ?? errObj?.code ?? errObj?.error?.code);

  if (statusCandidate === 400 || /API_KEY_INVALID/i.test(rawMessage)) {
    return {
      status: 400,
      message: 'API key appears invalid. Please check your environment secrets.',
    };
  }
  if (statusCandidate === 403 || /PERMISSION_DENIED/i.test(rawMessage)) {
    return {
      status: 403,
      message: 'Voiceover permission denied. Please check your API key configuration.',
    };
  }
  if (statusCandidate === 429 || /RESOURCE_EXHAUSTED|quota|rate limit/i.test(rawMessage)) {
    return {
      status: 429,
      message: 'Voiceover rate limit reached. Please wait a moment and try again.',
    };
  }
  if (statusCandidate >= 400 && statusCandidate < 600) {
    return { status: statusCandidate, message: rawMessage };
  }
  return { status: 500, message: rawMessage };
}

const MAX_CONCURRENT_TTS = 2;
let activeTtsCount = 0;
const ttsWaitQueue: Array<() => void> = [];

async function withTtsSlot<T>(task: () => Promise<T>): Promise<T> {
  if (activeTtsCount >= MAX_CONCURRENT_TTS) {
    await new Promise<void>((resolve) => {
      ttsWaitQueue.push(resolve);
    });
  }
  activeTtsCount += 1;
  try {
    return await task();
  } finally {
    activeTtsCount -= 1;
    const next = ttsWaitQueue.shift();
    if (next) next();
  }
}

function isRateLimitError(error: unknown): boolean {
  const errObj = error as {
    status?: number;
    code?: number;
    message?: string;
    error?: { code?: number; message?: string };
  };
  const status = Number(errObj?.status ?? errObj?.code ?? errObj?.error?.code);
  const msg = errObj?.error?.message || errObj?.message || '';
  return status === 429 || /RESOURCE_EXHAUSTED|quota|rate/i.test(msg);
}

async function callTtsModel(
  audioAi: GoogleGenAI,
  model: 'gemini-3.8-flash-lite-tts' | 'gemini-3.8-flash-tts',
  text: string,
  baseVoice: VoicePersona['baseVoice'],
  style: string
): Promise<Buffer> {
  const interaction = await audioAi.interactions.create({
    model,
    input: [
      {
        type: 'text',
        text,
        annotations: [
          {
            type: 'speech_metadata',
            style,
          },
        ],
      },
    ],
    response_format: { type: 'audio' },
    generation_config: {
      speech_config: [
        {
          language: 'en-US',
          voice: baseVoice,
        },
      ],
    },
    store: false,
  });

  const audio = interaction.output_audio;
  if (!audio?.data) {
    throw new Error('The voiceover service returned no audio data.');
  }

  return Buffer.from(audio.data, 'base64');
}

async function generateVoiceoverWav(
  audioAi: GoogleGenAI,
  text: string,
  voiceId: VoiceId,
  speed: SpeechSpeed,
  mode: SpeechMode
): Promise<Buffer> {
  const persona = VOICE_PERSONAS[voiceId];
  const baseStyle = speed === 'slow' ? persona.slowStyle : persona.normalStyle;
  let style = baseStyle;
  if (mode === 'question') {
    style = `${baseStyle} Read this quiz question clearly and warmly; pronounce English words naturally and pronounce the uppercase Indonesian vocabulary word with natural Indonesian syllable stress.`;
  } else if (mode === 'feedback') {
    style = `${baseStyle} Speak this encouraging answer feedback warmly and clearly for a young child; pronounce English words naturally and pronounce any uppercase Indonesian word with natural Indonesian syllable stress.`;
  }

  return withTtsSlot(async () => {
    try {
      // Use gemini-3.8-flash-lite-tts as primary for low latency and high throughput
      return await callTtsModel(
        audioAi,
        'gemini-3.8-flash-lite-tts',
        text,
        persona.baseVoice,
        style
      );
    } catch (primaryError) {
      if (!isRateLimitError(primaryError)) {
        throw primaryError;
      }
      await new Promise((resolve) => setTimeout(resolve, 350));
      return callTtsModel(
        audioAi,
        'gemini-3.8-flash-tts',
        text,
        persona.baseVoice,
        style
      );
    }
  });
}

export interface TtsRequestValidationResult {
  ok: true;
  text: string;
  voiceId: VoiceId;
  speed: SpeechSpeed;
  mode: SpeechMode;
}

export function validateTtsRequestBody(body: unknown): TtsRequestValidationResult | {
  ok: false;
  status: number;
  error: string;
} {
  const payload = (body ?? {}) as {
    text?: unknown;
    voiceId?: unknown;
    speed?: unknown;
    mode?: unknown;
  };

  if (typeof payload.text !== 'string') {
    return { ok: false, status: 400, error: 'Please provide text to speak.' };
  }

  const text = payload.text.trim().replace(/\s+/g, ' ');
  if (!text || text.length > 240) {
    return {
      ok: false,
      status: 400,
      error: 'Text must be between 1 and 240 characters.',
    };
  }

  if (typeof payload.voiceId !== 'string' || !VALID_VOICE_IDS.has(payload.voiceId)) {
    return {
      ok: false,
      status: 400,
      error: 'Please choose a valid voice: male, female, boy, girl, or elderly.',
    };
  }

  return {
    ok: true,
    text,
    voiceId: payload.voiceId as VoiceId,
    speed: payload.speed === 'slow' ? 'slow' : 'normal',
    mode:
      payload.mode === 'question' || payload.mode === 'feedback'
        ? payload.mode
        : 'word',
  };
}

export async function synthesizeVoiceover(params: {
  text: string;
  voiceId: VoiceId;
  speed: SpeechSpeed;
  mode: SpeechMode;
}): Promise<Buffer> {
  const audioAi = getAudioAiClient();
  if (!audioAi) {
    const err = new Error(
      'AI voiceover is not configured yet. Please add GEMINI_API_KEY in environment settings.'
    ) as Error & { status?: number };
    err.status = 503;
    throw err;
  }

  const cacheKey = `${params.voiceId}:${params.speed}:${params.mode}:${params.text.toLowerCase()}`;
  const cached = getCachedAudio(cacheKey);
  if (cached) return cached;

  let pending = inFlightRequests.get(cacheKey);
  if (!pending) {
    pending = generateVoiceoverWav(
      audioAi,
      params.text,
      params.voiceId,
      params.speed,
      params.mode
    )
      .then((buffer) => {
        setCachedAudio(cacheKey, buffer);
        return buffer;
      })
      .finally(() => {
        inFlightRequests.delete(cacheKey);
      });
    inFlightRequests.set(cacheKey, pending);
  }

  return pending;
}
