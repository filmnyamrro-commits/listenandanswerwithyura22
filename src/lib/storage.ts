import type { CategoryId } from '../data/vocabulary';
import { DEFAULT_VOICE_ID, isValidVoiceId, type VoiceId } from '../data/voices';
import type { SpeechSpeed } from './speech';

export interface CategoryProgress {
  bestScore: number;
  attempts: number;
  lastScore: number;
}

export interface StoredState {
  playerName: string;
  speed: SpeechSpeed;
  voiceId: VoiceId;
  progress: Partial<Record<CategoryId, CategoryProgress>>;
}

const STORAGE_KEY = 'hearword_quiz_state_v1';

const DEFAULT_STATE: StoredState = {
  playerName: '',
  speed: 'normal',
  voiceId: DEFAULT_VOICE_ID,
  progress: {},
};

export function loadStoredState(): StoredState {
  if (typeof window === 'undefined') return DEFAULT_STATE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw) as Partial<StoredState>;
    return {
      playerName: typeof parsed.playerName === 'string' ? parsed.playerName.slice(0, 32) : '',
      speed: parsed.speed === 'slow' ? 'slow' : 'normal',
      voiceId: isValidVoiceId(parsed.voiceId) ? parsed.voiceId : DEFAULT_VOICE_ID,
      progress: parsed.progress ?? {},
    };
  } catch {
    return DEFAULT_STATE;
  }
}

export function savePlayerName(playerName: string): void {
  const current = loadStoredState();
  const next: StoredState = { ...current, playerName: playerName.slice(0, 32) };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
}

export function saveSpeed(speed: SpeechSpeed): void {
  const current = loadStoredState();
  const next: StoredState = { ...current, speed };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
}

export function saveVoiceId(voiceId: VoiceId): void {
  const current = loadStoredState();
  const next: StoredState = { ...current, voiceId };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
}

export function recordCategoryResult(categoryId: CategoryId, score: number): StoredState {
  const current = loadStoredState();
  const existing = current.progress[categoryId];
  const updated: CategoryProgress = {
    bestScore: existing ? Math.max(existing.bestScore, score) : score,
    attempts: existing ? existing.attempts + 1 : 1,
    lastScore: score,
  };
  const next: StoredState = {
    ...current,
    progress: {
      ...current.progress,
      [categoryId]: updated,
    },
  };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}
