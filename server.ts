import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

type VoiceId = 'male' | 'female' | 'boy' | 'girl' | 'elderly';
type SpeechSpeed = 'normal' | 'slow';

interface VoicePersona {
  baseVoice: 'Fenrir' | 'Kore' | 'Puck' | 'Zephyr' | 'Charon';
  normalStyle: string;
  slowStyle: string;
}

const VOICE_PERSONAS: Record<VoiceId, VoicePersona> = {
  male: {
    baseVoice: 'Fenrir',
    normalStyle:
      'Warm, deep, clear adult male English teacher speaking distinctly for young children aged 4 to 8',
    slowStyle:
      'Warm, deep, clear adult male English teacher speaking very slowly and carefully for young children aged 4 to 8',
  },
  female: {
    baseVoice: 'Kore',
    normalStyle:
      'Warm, bright, friendly adult female English teacher speaking clearly and gently for young children aged 4 to 8',
    slowStyle:
      'Warm, bright, friendly adult female English teacher speaking very slowly and carefully for young children aged 4 to 8',
  },
  boy: {
    baseVoice: 'Puck',
    normalStyle:
      'Cheerful, bright 8-year-old boy with a clear youthful higher-pitched voice pronouncing English clearly for kids',
    slowStyle:
      'Cheerful, bright 8-year-old boy with a clear youthful higher-pitched voice speaking very slowly and distinctly for kids',
  },
  girl: {
    baseVoice: 'Zephyr',
    normalStyle:
      'Sweet, cheerful 7-year-old girl with a light youthful child voice pronouncing English clearly for kids',
    slowStyle:
      'Sweet, cheerful 7-year-old girl with a light youthful child voice speaking very slowly and distinctly for kids',
  },
  elderly: {
    baseVoice: 'Charon',
    normalStyle:
      'Kind, gentle, warm elderly grandparent with a soft, calm, older voice speaking clearly for young children',
    slowStyle:
      'Kind, gentle, warm elderly grandparent with a soft, calm, older voice speaking very slowly and carefully for young children',
  },
};

const VALID_VOICE_IDS = new Set<string>(Object.keys(VOICE_PERSONAS));
const MAX_CACHE_ENTRIES = 450;
const audioCache = new Map<string, Buffer>();

// Audio TTS requires v1beta (SDK 3.0+ defaults to v1).
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

function getCachedAudio(key: string): Buffer | undefined {
  const existing = audioCache.get(key);
  if (!existing) return undefined;
  // Refresh insertion order for basic LRU eviction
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

function parseErrorStatus(error: unknown): { status: number; message: string } {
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
      message: 'API key appears invalid. Please check Settings > Secrets.',
    };
  }
  if (statusCandidate === 403 || /PERMISSION_DENIED/i.test(rawMessage)) {
    return {
      status: 403,
      message: 'Voiceover permission denied. Please check your API key in Settings > Secrets.',
    };
  }
  if (statusCandidate === 429 || /RESOURCE_EXHAUSTED|quota/i.test(rawMessage)) {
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

type SpeechMode = 'word' | 'question' | 'feedback';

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
  model: 'gemini-3.8-flash-tts' | 'gemini-3.8-flash-lite-tts',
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
  text: string,
  voiceId: VoiceId,
  speed: SpeechSpeed,
  mode: SpeechMode
): Promise<Buffer> {
  const persona = VOICE_PERSONAS[voiceId];
  const baseStyle = speed === 'slow' ? persona.slowStyle : persona.normalStyle;
  let style = baseStyle;
  if (mode === 'question') {
    style = `${baseStyle}. Read this quiz question clearly and warmly; pronounce the English words naturally and pronounce the uppercase Indonesian vocabulary word with natural Indonesian syllable stress.`;
  } else if (mode === 'feedback') {
    style = `${baseStyle}. Speak this encouraging answer feedback warmly and clearly for a young child; pronounce the English words naturally and pronounce any uppercase Indonesian word with natural Indonesian syllable stress.`;
  }

  return withTtsSlot(async () => {
    try {
      return await callTtsModel(
        'gemini-3.8-flash-tts',
        text,
        persona.baseVoice,
        style
      );
    } catch (primaryError) {
      if (!isRateLimitError(primaryError)) {
        throw primaryError;
      }
      // Fall back to the higher-throughput TTS model with the same voice & style
      await new Promise((resolve) => setTimeout(resolve, 350));
      return callTtsModel(
        'gemini-3.8-flash-lite-tts',
        text,
        persona.baseVoice,
        style
      );
    }
  });
}

const inFlightRequests = new Map<string, Promise<Buffer>>();

async function startServer(): Promise<void> {
  const app = express();
  const isProd = process.env.NODE_ENV === 'production';
  const port = Number(process.env.PORT) || 3000;
  const __dirname = path.dirname(fileURLToPath(import.meta.url));

  app.use(express.json({ limit: '16kb' }));

  app.post('/api/tts', async (req: Request, res: Response) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error:
            'AI voiceover is not configured yet. Please add your API key in Settings > Secrets.',
        });
        return;
      }

      const rawText = req.body?.text;
      const rawVoiceId = req.body?.voiceId;
      const rawSpeed = req.body?.speed;
      const rawMode = req.body?.mode;

      if (typeof rawText !== 'string') {
        res.status(400).json({ error: 'Please provide text to speak.' });
        return;
      }

      const text = rawText.trim().replace(/\s+/g, ' ');
      if (!text || text.length > 240) {
        res.status(400).json({
          error: 'Text must be between 1 and 240 characters.',
        });
        return;
      }

      if (typeof rawVoiceId !== 'string' || !VALID_VOICE_IDS.has(rawVoiceId)) {
        res.status(400).json({
          error: 'Please choose a valid voice: male, female, boy, girl, or elderly.',
        });
        return;
      }

      const voiceId = rawVoiceId as VoiceId;
      const speed: SpeechSpeed = rawSpeed === 'slow' ? 'slow' : 'normal';
      const mode: SpeechMode =
        rawMode === 'question' || rawMode === 'feedback' ? rawMode : 'word';
      const cacheKey = `${voiceId}:${speed}:${mode}:${text.toLowerCase()}`;

      const cached = getCachedAudio(cacheKey);
      if (cached) {
        res.setHeader('Content-Type', 'audio/wav');
        res.setHeader('Cache-Control', 'public, max-age=3600');
        res.send(cached);
        return;
      }

      let pending = inFlightRequests.get(cacheKey);
      if (!pending) {
        pending = generateVoiceoverWav(text, voiceId, speed, mode)
          .then((buffer) => {
            setCachedAudio(cacheKey, buffer);
            return buffer;
          })
          .finally(() => {
            inFlightRequests.delete(cacheKey);
          });
        inFlightRequests.set(cacheKey, pending);
      }

      const wavBuffer = await pending;
      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.send(wavBuffer);
    } catch (error) {
      const { status, message } = parseErrorStatus(error);
      res.status(status).json({ error: message });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'Not found' });
        return;
      }
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`HearWord server listening on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
