import { useEffect, useRef, useState } from 'react';
import { Volume2, ArrowRight, AlertCircle, Loader2, User } from 'lucide-react';
import { CATEGORIES, type CategoryId } from '../data/vocabulary';
import { getVoiceOption, VOICE_OPTIONS, type VoiceId } from '../data/voices';
import type { CategoryProgress } from '../lib/storage';
import {
  getVoiceEngineStatus,
  speakEnglish,
  subscribeVoiceEngineStatus,
  type SpeechSpeed,
  type VoiceEngineStatus,
} from '../lib/speech';
import { SoundWave } from './SoundWave';
import { VoicePicker } from './VoicePicker';

interface CategoryHomeProps {
  playerName: string;
  nameError: string | null;
  progress: Partial<Record<CategoryId, CategoryProgress>>;
  speed: SpeechSpeed;
  voiceId: VoiceId;
  onChangeName: (name: string) => void;
  onChangeSpeed: (speed: SpeechSpeed) => void;
  onChangeVoice: (voiceId: VoiceId) => void;
  onStartCategory: (categoryId: CategoryId) => void;
  nameInputRef: React.RefObject<HTMLInputElement | null>;
}

const ACCENT_STYLES: Record<
  CategoryId,
  {
    numberText: string;
    ringHover: string;
    buttonHover: string;
    barColor: string;
  }
> = {
  animals: {
    numberText: 'text-sky-700',
    ringHover: 'hover:border-sky-300 focus-visible:ring-sky-500',
    buttonHover: 'group-hover:text-sky-700',
    barColor: 'bg-sky-600',
  },
  food: {
    numberText: 'text-teal-700',
    ringHover: 'hover:border-teal-300 focus-visible:ring-teal-500',
    buttonHover: 'group-hover:text-teal-700',
    barColor: 'bg-teal-600',
  },
  objects: {
    numberText: 'text-amber-700',
    ringHover: 'hover:border-amber-300 focus-visible:ring-amber-500',
    buttonHover: 'group-hover:text-amber-700',
    barColor: 'bg-amber-600',
  },
  nature: {
    numberText: 'text-rose-700',
    ringHover: 'hover:border-rose-300 focus-visible:ring-rose-500',
    buttonHover: 'group-hover:text-rose-700',
    barColor: 'bg-rose-600',
  },
};

export function CategoryHome({
  playerName,
  nameError,
  progress,
  speed,
  voiceId,
  onChangeName,
  onChangeSpeed,
  onChangeVoice,
  onStartCategory,
  nameInputRef,
}: CategoryHomeProps) {
  const [voiceState, setVoiceState] = useState<{
    id: VoiceId | null;
    status: 'idle' | 'loading' | 'playing';
  }>({ id: null, status: 'idle' });
  const [voiceEngineStatus, setVoiceEngineStatus] = useState<VoiceEngineStatus>(() =>
    getVoiceEngineStatus()
  );
  const [audioError, setAudioError] = useState<string | null>(null);
  const localRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return subscribeVoiceEngineStatus(setVoiceEngineStatus);
  }, []);

  const assignInputRef = (node: HTMLInputElement | null) => {
    localRef.current = node;
    if (nameInputRef && 'current' in nameInputRef) {
      nameInputRef.current = node;
    }
  };

  const previewVoice = (targetVoiceId: VoiceId, customSpeed?: SpeechSpeed) => {
    const voice = getVoiceOption(targetVoiceId);
    setAudioError(null);

    speakEnglish(voice.samplePhrase, targetVoiceId, customSpeed ?? speed, {
      onLoading: () => setVoiceState({ id: targetVoiceId, status: 'loading' }),
      onStart: () => setVoiceState({ id: targetVoiceId, status: 'playing' }),
      onEnd: () => setVoiceState({ id: null, status: 'idle' }),
      onError: (message) => {
        setVoiceState({ id: null, status: 'idle' });
        setAudioError(message);
      },
    });
  };

  const handleSelectVoice = (nextVoiceId: VoiceId, preview: boolean) => {
    onChangeVoice(nextVoiceId);
    if (preview) {
      previewVoice(nextVoiceId);
    }
  };

  const isTestingCurrent =
    voiceState.id === voiceId && voiceState.status !== 'idle';
  const trimmedName = playerName.trim();

  const fallbackMissingLabels = VOICE_OPTIONS.filter(
    (option) => !voiceEngineStatus.profiles[option.id]?.isDistinct
  ).map((option) => option.label);

  const fallbackImperfectLabels = VOICE_OPTIONS.filter((option) => {
    const profile = voiceEngineStatus.profiles[option.id];
    return profile?.isDistinct && !profile.isGenuineMatch;
  }).map((option) => option.label);

  let voiceSummaryText = '5 distinct voices ready · Tap any choice to preview';
  if (voiceEngineStatus.mode === 'checking') {
    voiceSummaryText = 'Checking available voices...';
  } else if (voiceEngineStatus.mode === 'browser-fallback') {
    if (voiceEngineStatus.distinctCount === 5 && fallbackImperfectLabels.length === 0) {
      voiceSummaryText = '5 distinct device voices ready · Tap any choice to preview';
    } else if (voiceEngineStatus.distinctCount === 5) {
      voiceSummaryText = `5 separate browser voices found · ${fallbackImperfectLabels.join(', ')} use closest match`;
    } else {
      voiceSummaryText = `${voiceEngineStatus.distinctCount} of 5 distinct voices available on this device`;
    }
  }

  return (
    <main className="mx-auto w-full max-w-5xl px-4 pb-12 pt-6 sm:px-8 sm:pb-16 sm:pt-12">
      <section className="mx-auto max-w-2xl text-center">
        <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900 sm:text-5xl [text-wrap:balance]">
          Listen closely and find the right English word
        </h1>
        <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-slate-600 sm:mt-4 sm:text-lg">
          Enter your name, pick a voice, and tap the four speaker buttons to hear
          English choices for each Indonesian word.
        </p>

        <div className="mx-auto mt-7 max-w-md text-left">
          <label
            htmlFor="player-name-input"
            className="font-display mb-2 flex items-center justify-between text-sm font-semibold text-slate-800"
          >
            <span>Your name</span>
            {trimmedName && (
              <span className="font-sans text-xs font-medium text-sky-700">
                Ready to listen, {trimmedName}
              </span>
            )}
          </label>
          <div className="relative">
            <User
              className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              ref={assignInputRef}
              id="player-name-input"
              type="text"
              value={playerName}
              maxLength={32}
              autoComplete="given-name"
              placeholder="Type your name here"
              onChange={(event) => onChangeName(event.target.value)}
              aria-invalid={Boolean(nameError)}
              aria-describedby={nameError ? 'player-name-error' : undefined}
              className={`min-h-[54px] w-full rounded-2xl border-2 bg-white pl-12 pr-4 font-display text-lg font-medium text-slate-900 placeholder:text-slate-400 transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sky-200 ${
                nameError
                  ? 'border-rose-400 focus-visible:border-rose-500 focus-visible:ring-rose-200'
                  : 'border-slate-200 focus-visible:border-sky-500'
              }`}
            />
          </div>
          {nameError && (
            <p
              id="player-name-error"
              role="alert"
              className="mt-2 flex items-center gap-1.5 text-sm font-medium text-rose-700"
            >
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{nameError}</span>
            </p>
          )}
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <div
            className="inline-flex items-center rounded-xl border border-slate-200 bg-white p-1"
            role="group"
            aria-label="Voice speed"
          >
            <button
              type="button"
              onClick={() => onChangeSpeed('normal')}
              className={`min-h-[40px] rounded-lg px-4 py-1.5 text-sm font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
                speed === 'normal'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Normal Speed
            </button>
            <button
              type="button"
              onClick={() => onChangeSpeed('slow')}
              className={`min-h-[40px] rounded-lg px-4 py-1.5 text-sm font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
                speed === 'slow'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Slow Speed
            </button>
          </div>

          <button
            type="button"
            onClick={() => previewVoice(voiceId)}
            className="inline-flex min-h-[48px] items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 whitespace-nowrap shrink-0 transition-all hover:border-sky-300 hover:bg-sky-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 active:translate-y-px"
          >
            {voiceState.id === voiceId && voiceState.status === 'loading' ? (
              <Loader2 className="h-4 w-4 animate-spin text-sky-600" aria-hidden="true" />
            ) : voiceState.id === voiceId && voiceState.status === 'playing' ? (
              <SoundWave className="h-4 gap-0.5 text-sky-600" barClassName="w-1 bg-sky-600" />
            ) : (
              <Volume2 className="h-4 w-4 text-sky-600" aria-hidden="true" />
            )}
            <span>{isTestingCurrent ? 'Playing...' : 'Preview Voice'}</span>
          </button>
        </div>
      </section>

      <section className="mt-10 sm:mt-12" aria-labelledby="voiceover-heading">
        <div className="mb-3.5 flex flex-wrap items-baseline justify-between gap-2">
          <h2
            id="voiceover-heading"
            className="font-display text-lg font-semibold text-slate-900"
          >
            Voiceover
          </h2>
          <p className="text-sm text-slate-500">{voiceSummaryText}</p>
        </div>

        <VoicePicker
          selectedVoiceId={voiceId}
          activeVoiceState={voiceState}
          onSelectVoice={handleSelectVoice}
        />

        {voiceEngineStatus.mode === 'browser-fallback' &&
          fallbackMissingLabels.length > 0 && (
            <p className="mt-3 text-xs leading-relaxed text-amber-800">
              This device&apos;s built-in browser speech does not include separate voices for{' '}
              {fallbackMissingLabels.join(', ')}. Those choices share the closest installed
              voice on this browser.
            </p>
          )}

        {audioError && (
          <div
            role="alert"
            className="mt-4 flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-left text-sm text-amber-900"
          >
            <AlertCircle className="h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
            <span>{audioError}</span>
          </div>
        )}
      </section>

      <section className="mt-10 sm:mt-12" aria-labelledby="categories-heading">
        <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
          <h2
            id="categories-heading"
            className="font-display text-xl font-semibold text-slate-900"
          >
            Choose a category
          </h2>
          <p className="text-sm text-slate-500">
            4 categories · 20 questions each · Audio only
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5">
          {CATEGORIES.map((category, index) => {
            const catProgress = progress[category.id];
            const accent = ACCENT_STYLES[category.id];
            const indexLabel = `0${index + 1}`;

            return (
              <button
                key={category.id}
                type="button"
                onClick={() => onStartCategory(category.id)}
                className={`group flex w-full flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 text-left shadow-[0_3px_0_rgba(15,23,42,0.04)] transition-all duration-150 hover:-translate-y-0.5 hover:shadow-[0_6px_0_rgba(15,23,42,0.05)] focus-visible:outline-none focus-visible:ring-2 sm:p-7 ${accent.ringHover}`}
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className={`font-display text-sm font-semibold tabular-nums ${accent.numberText}`}>
                      {indexLabel}
                    </div>
                    <h3 className="font-display mt-2 text-2xl font-bold tracking-tight text-slate-900">
                      {category.name}
                    </h3>
                    <p className="mt-1 text-sm font-medium text-slate-500">
                      {category.indonesianName}
                    </p>
                  </div>
                  <div
                    className={`h-10 w-1.5 rounded-full opacity-80 ${accent.barColor}`}
                    aria-hidden="true"
                  />
                </div>

                <div className="mt-7 flex items-center justify-between gap-4 border-t border-slate-100 pt-4">
                  <div className="flex items-center gap-2 text-sm text-slate-600 tabular-nums">
                    <span>{category.items.length} questions</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {catProgress
                        ? `Best ${catProgress.bestScore}/${category.items.length}`
                        : 'Not played yet'}
                    </span>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900 whitespace-nowrap shrink-0 transition-colors ${accent.buttonHover}`}
                  >
                    <span>Start</span>
                    <ArrowRight
                      className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </main>
  );
}
