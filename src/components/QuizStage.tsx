import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Loader2,
  RotateCcw,
  Volume2,
  XCircle,
} from 'lucide-react';
import {
  OPTION_LETTERS,
  pickEncouragement,
  type Category,
  type QuizOption,
  type QuizQuestion,
} from '../data/vocabulary';
import {
  isValidVoiceId,
  VOICE_OPTIONS,
  type VoiceId,
} from '../data/voices';
import {
  getVoiceEngineStatus,
  initSpeechVoices,
  playFeedbackTone,
  prefetchVoiceover,
  speakEnglish,
  speakIndonesianQuestion,
  stopSpeech,
  subscribeVoiceEngineStatus,
  unlockAudioPlayback,
  type SpeechSpeed,
  type VoiceEngineStatus,
} from '../lib/speech';
import { ObjectPicture } from './ObjectPicture';
import { SoundWave } from './SoundWave';

export interface AnsweredRecord {
  question: QuizQuestion;
  selectedLetter: 'A' | 'B' | 'C' | 'D';
  selectedWord: string;
  heardCount: number;
  isCorrect: boolean;
}

interface QuizStageProps {
  playerName: string;
  category: Category;
  questions: QuizQuestion[];
  speed: SpeechSpeed;
  voiceId: VoiceId;
  onChangeSpeed: (speed: SpeechSpeed) => void;
  onChangeVoice: (voiceId: VoiceId) => void;
  onExit: () => void;
  onComplete: (records: AnsweredRecord[]) => void;
}

const LETTER_PALETTES: Record<
  'A' | 'B' | 'C' | 'D',
  {
    circleIdle: string;
    circleActive: string;
    badgeText: string;
    selectedBorder: string;
    selectedBg: string;
    waveBar: string;
  }
> = {
  A: {
    circleIdle: 'bg-sky-50 text-sky-700 border-sky-200',
    circleActive: 'bg-sky-600 text-white border-sky-600',
    badgeText: 'text-sky-700',
    selectedBorder: 'border-sky-500 ring-2 ring-sky-200',
    selectedBg: 'bg-sky-50/70',
    waveBar: 'bg-white',
  },
  B: {
    circleIdle: 'bg-teal-50 text-teal-700 border-teal-200',
    circleActive: 'bg-teal-600 text-white border-teal-600',
    badgeText: 'text-teal-700',
    selectedBorder: 'border-teal-500 ring-2 ring-teal-200',
    selectedBg: 'bg-teal-50/70',
    waveBar: 'bg-white',
  },
  C: {
    circleIdle: 'bg-amber-50 text-amber-700 border-amber-200',
    circleActive: 'bg-amber-600 text-white border-amber-600',
    badgeText: 'text-amber-700',
    selectedBorder: 'border-amber-500 ring-2 ring-amber-200',
    selectedBg: 'bg-amber-50/70',
    waveBar: 'bg-white',
  },
  D: {
    circleIdle: 'bg-rose-50 text-rose-700 border-rose-200',
    circleActive: 'bg-rose-600 text-white border-rose-600',
    badgeText: 'text-rose-700',
    selectedBorder: 'border-rose-500 ring-2 ring-rose-200',
    selectedBg: 'bg-rose-50/70',
    waveBar: 'bg-white',
  },
};

function buildFeedbackDetails(params: {
  playerName: string;
  question: QuizQuestion;
  selectedWord: string;
  heardCount: number;
  isCorrect: boolean;
  encouragement: string;
}): { spokenText: string; coachingNote: string } {
  const {
    playerName,
    question,
    selectedWord,
    heardCount,
    isCorrect,
    encouragement,
  } = params;
  const nameSuffix = playerName ? `, ${playerName}` : '';

  if (isCorrect) {
    const coachingNote =
      heardCount === 4
        ? 'Great habit: you listened to all 4 speaker buttons before choosing.'
        : 'Well done! For an extra challenge, try listening to all 4 speakers every time.';
    const spokenText = `Correct! ${encouragement.replace(/!$/, '')}${nameSuffix}. The English word is ${question.correctEnglish}.`;
    return { spokenText, coachingNote };
  }

  let coachingNote = `Replay ${question.correctEnglish} and ${selectedWord} above to hear the difference clearly.`;
  if (heardCount < 4) {
    coachingNote = `You listened to ${heardCount} of 4 speakers. Try hearing all four choices before choosing next time.`;
  } else if (question.correctEnglish.length >= 7) {
    coachingNote = `${question.correctEnglish} is a longer word. Switching to Slow Speed helps you catch every sound.`;
  }

  const spokenText = `Not quite${nameSuffix}. You picked ${selectedWord}. The correct English word is ${question.correctEnglish}. Keep listening!`;
  return { spokenText, coachingNote };
}

export function QuizStage({
  playerName,
  category,
  questions,
  speed,
  voiceId,
  onChangeSpeed,
  onChangeVoice,
  onExit,
  onComplete,
}: QuizStageProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedLetter, setSelectedLetter] = useState<'A' | 'B' | 'C' | 'D' | null>(null);
  const [heardByIndex, setHeardByIndex] = useState<
    Partial<Record<number, ReadonlyArray<'A' | 'B' | 'C' | 'D'>>>
  >({});
  const [recordsByIndex, setRecordsByIndex] = useState<
    Partial<Record<number, AnsweredRecord>>
  >({});
  const [activeAudioSlot, setActiveAudioSlot] = useState<
    'A' | 'B' | 'C' | 'D' | 'question' | 'feedback' | 'reveal' | null
  >(null);
  const [activeAudioStatus, setActiveAudioStatus] = useState<'idle' | 'loading' | 'playing'>('idle');
  const [audioError, setAudioError] = useState<string | null>(null);

  const [voiceEngineStatus, setVoiceEngineStatus] = useState<VoiceEngineStatus>(() =>
    getVoiceEngineStatus()
  );
  const revealTimerRef = useRef<number | null>(null);
  const speechSupported =
    voiceEngineStatus.mode === 'studio-tts' ||
    voiceEngineStatus.mode === 'checking' ||
    (typeof window !== 'undefined' && 'speechSynthesis' in window);

  const question = questions[currentIndex];
  const totalQuestions = questions.length;
  const isFirstQuestion = currentIndex === 0;
  const isLastQuestion = currentIndex === totalQuestions - 1;

  const currentRecord = recordsByIndex[currentIndex];
  const submitted = Boolean(currentRecord);
  const heardLetters = heardByIndex[currentIndex] ?? [];
  const activeSelectedLetter = submitted
    ? currentRecord?.selectedLetter ?? null
    : selectedLetter;

  const answeredCount = useMemo(
    () => Object.keys(recordsByIndex).length,
    [recordsByIndex]
  );
  const score = useMemo(
    () => Object.values(recordsByIndex).filter((r) => r?.isCorrect).length,
    [recordsByIndex]
  );
  const progressPercent = (answeredCount / totalQuestions) * 100;

  useEffect(() => {
    initSpeechVoices();
    const unsubscribe = subscribeVoiceEngineStatus(setVoiceEngineStatus);
    return () => {
      unsubscribe();
      stopSpeech();
      if (revealTimerRef.current !== null) {
        window.clearTimeout(revealTimerRef.current);
      }
    };
  }, []);

  const clearRevealTimer = () => {
    if (revealTimerRef.current !== null) {
      window.clearTimeout(revealTimerRef.current);
      revealTimerRef.current = null;
    }
  };

  const playQuestionAudio = useCallback(
    (indonesianWord: string, silentAutoplay: boolean) => {
      clearRevealTimer();
      setAudioError(null);
      speakIndonesianQuestion(indonesianWord, voiceId, speed, {
        silentAutoplay,
        onLoading: () => {
          setActiveAudioSlot('question');
          setActiveAudioStatus('loading');
        },
        onStart: () => {
          setActiveAudioSlot('question');
          setActiveAudioStatus('playing');
        },
        onEnd: () => {
          setActiveAudioSlot((current) =>
            current === 'question' ? null : current
          );
          setActiveAudioStatus('idle');
        },
        onError: (message) => {
          setActiveAudioSlot((current) =>
            current === 'question' ? null : current
          );
          setActiveAudioStatus('idle');
          if (!silentAutoplay) {
            setAudioError(message);
          }
        },
      });
    },
    [voiceId, speed]
  );

  // Automatically read the Indonesian question when entering an unanswered question
  const autoReadKeyRef = useRef<string>('');
  useEffect(() => {
    if (!question || submitted) return;
    const key = `${question.id}-${currentIndex}-${voiceId}-${speed}`;
    if (autoReadKeyRef.current === key) return;
    autoReadKeyRef.current = key;
    playQuestionAudio(question.indonesian, true);
  }, [question, currentIndex, voiceId, speed, submitted, playQuestionAudio]);

  // Gently stagger prefetch of the four answer words when studio TTS is ready
  useEffect(() => {
    if (!question || submitted || voiceEngineStatus.mode !== 'studio-tts') return;
    const timers = question.options.map((opt, idx) =>
      window.setTimeout(() => {
        prefetchVoiceover(opt.word, voiceId, speed, 'word');
      }, 500 + idx * 450)
    );
    return () => {
      timers.forEach((timerId) => window.clearTimeout(timerId));
    };
  }, [question, submitted, voiceId, speed, voiceEngineStatus.mode]);

  const playOptionAudio = useCallback(
    (option: QuizOption) => {
      unlockAudioPlayback();
      clearRevealTimer();
      setAudioError(null);

      setHeardByIndex((prev) => {
        const current = prev[currentIndex] ?? [];
        if (current.includes(option.letter)) return prev;
        return { ...prev, [currentIndex]: [...current, option.letter] };
      });

      if (!submitted) {
        setSelectedLetter(option.letter);
      }

      // Reusable voiceover engine connected to all 320 options
      speakEnglish(option.word, voiceId, speed, {
        mode: 'word',
        onLoading: () => {
          setActiveAudioSlot(option.letter);
          setActiveAudioStatus('loading');
        },
        onStart: () => {
          setActiveAudioSlot(option.letter);
          setActiveAudioStatus('playing');
        },
        onEnd: () => {
          setActiveAudioSlot((current) =>
            current === option.letter ? null : current
          );
          setActiveAudioStatus('idle');
        },
        onError: (message) => {
          setActiveAudioSlot((current) =>
            current === option.letter ? null : current
          );
          setActiveAudioStatus('idle');
          setAudioError(message);
        },
      });
    },
    [currentIndex, voiceId, speed, submitted]
  );

  const playSpokenFeedback = useCallback(
    (text: string) => {
      setAudioError(null);
      speakEnglish(text, voiceId, speed, {
        mode: 'feedback',
        onLoading: () => {
          setActiveAudioSlot('feedback');
          setActiveAudioStatus('loading');
        },
        onStart: () => {
          setActiveAudioSlot('feedback');
          setActiveAudioStatus('playing');
        },
        onEnd: () => {
          setActiveAudioSlot((current) =>
            current === 'feedback' ? null : current
          );
          setActiveAudioStatus('idle');
        },
        onError: (message) => {
          setActiveAudioSlot((current) =>
            current === 'feedback' ? null : current
          );
          setActiveAudioStatus('idle');
          setAudioError(message);
        },
      });
    },
    [voiceId, speed]
  );

  const playCorrectRevealAudio = useCallback(
    (word: string) => {
      unlockAudioPlayback();
      setAudioError(null);
      speakEnglish(word, voiceId, speed, {
        mode: 'word',
        onLoading: () => {
          setActiveAudioSlot('reveal');
          setActiveAudioStatus('loading');
        },
        onStart: () => {
          setActiveAudioSlot('reveal');
          setActiveAudioStatus('playing');
        },
        onEnd: () => {
          setActiveAudioSlot((current) => (current === 'reveal' ? null : current));
          setActiveAudioStatus('idle');
        },
        onError: (message) => {
          setActiveAudioSlot((current) => (current === 'reveal' ? null : current));
          setActiveAudioStatus('idle');
          setAudioError(message);
        },
      });
    },
    [voiceId, speed]
  );

  const handleSubmit = useCallback(() => {
    if (!selectedLetter || submitted || !question) return;

    unlockAudioPlayback();
    const chosenOption = question.options.find((opt) => opt.letter === selectedLetter);
    const selectedWord = chosenOption?.word ?? '';
    const isCorrect = Boolean(chosenOption?.isCorrect);
    const encouragement = pickEncouragement(isCorrect, currentIndex);

    const { spokenText } = buildFeedbackDetails({
      playerName,
      question,
      selectedWord,
      heardCount: heardLetters.length,
      isCorrect,
      encouragement,
    });

    const newRecord: AnsweredRecord = {
      question,
      selectedLetter,
      selectedWord,
      heardCount: heardLetters.length,
      isCorrect,
    };

    setRecordsByIndex((prev) => ({
      ...prev,
      [currentIndex]: newRecord,
    }));
    setActiveAudioSlot(null);
    setActiveAudioStatus('idle');
    stopSpeech();

    playFeedbackTone(isCorrect ? 'correct' : 'incorrect');

    clearRevealTimer();
    revealTimerRef.current = window.setTimeout(() => {
      playSpokenFeedback(spokenText);
    }, 280);
  }, [
    selectedLetter,
    submitted,
    question,
    currentIndex,
    playerName,
    heardLetters.length,
    playSpokenFeedback,
  ]);

  const handlePrevious = useCallback(() => {
    if (isFirstQuestion) return;
    unlockAudioPlayback();
    clearRevealTimer();
    stopSpeech();
    setActiveAudioSlot(null);
    setActiveAudioStatus('idle');
    setAudioError(null);

    const targetIndex = currentIndex - 1;
    setCurrentIndex(targetIndex);
    setSelectedLetter(recordsByIndex[targetIndex]?.selectedLetter ?? null);
  }, [isFirstQuestion, currentIndex, recordsByIndex]);

  const handleNext = useCallback(() => {
    unlockAudioPlayback();
    clearRevealTimer();
    stopSpeech();
    setActiveAudioSlot(null);
    setActiveAudioStatus('idle');
    setAudioError(null);

    if (isLastQuestion) {
      const orderedRecords: AnsweredRecord[] = questions
        .map((_, idx) => recordsByIndex[idx])
        .filter((item): item is AnsweredRecord => Boolean(item));
      onComplete(orderedRecords);
      return;
    }

    const targetIndex = currentIndex + 1;
    setCurrentIndex(targetIndex);
    setSelectedLetter(recordsByIndex[targetIndex]?.selectedLetter ?? null);
  }, [isLastQuestion, questions, recordsByIndex, currentIndex, onComplete]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'SELECT' || target.tagName === 'INPUT')) {
        return;
      }
      if (!question) return;
      const key = event.key.toUpperCase();

      if (key === 'A' || key === '1') {
        event.preventDefault();
        playOptionAudio(question.options[0]);
      } else if (key === 'B' || key === '2') {
        event.preventDefault();
        playOptionAudio(question.options[1]);
      } else if (key === 'C' || key === '3') {
        event.preventDefault();
        playOptionAudio(question.options[2]);
      } else if (key === 'D' || key === '4') {
        event.preventDefault();
        playOptionAudio(question.options[3]);
      } else if (key === 'Q') {
        event.preventDefault();
        unlockAudioPlayback();
        playQuestionAudio(question.indonesian, false);
      } else if (event.key === 'ArrowLeft' && !isFirstQuestion) {
        event.preventDefault();
        handlePrevious();
      } else if (event.key === 'Enter') {
        if (!submitted && selectedLetter) {
          event.preventDefault();
          handleSubmit();
        } else if (submitted) {
          event.preventDefault();
          handleNext();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    question,
    isFirstQuestion,
    playOptionAudio,
    playQuestionAudio,
    submitted,
    selectedLetter,
    handlePrevious,
    handleSubmit,
    handleNext,
  ]);

  if (!question) return null;

  const isCorrectAnswer = submitted ? Boolean(currentRecord?.isCorrect) : false;
  const encouragement = pickEncouragement(isCorrectAnswer, currentIndex);
  const feedbackDetails =
    submitted && currentRecord
      ? buildFeedbackDetails({
          playerName,
          question,
          selectedWord: currentRecord.selectedWord,
          heardCount: currentRecord.heardCount,
          isCorrect: currentRecord.isCorrect,
          encouragement,
        })
      : null;

  const isQuestionLoading =
    activeAudioSlot === 'question' && activeAudioStatus === 'loading';
  const isQuestionPlaying =
    activeAudioSlot === 'question' && activeAudioStatus === 'playing';
  const isFeedbackLoading =
    activeAudioSlot === 'feedback' && activeAudioStatus === 'loading';
  const isFeedbackPlaying =
    activeAudioSlot === 'feedback' && activeAudioStatus === 'playing';
  const isRevealLoading =
    activeAudioSlot === 'reveal' && activeAudioStatus === 'loading';
  const isRevealPlaying =
    activeAudioSlot === 'reveal' && activeAudioStatus === 'playing';

  return (
    <main className="mx-auto w-full max-w-4xl px-4 pb-10 pt-3 sm:px-8 sm:pb-14 sm:pt-6">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                clearRevealTimer();
                stopSpeech();
                onExit();
              }}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-2 py-2 text-sm font-semibold text-slate-600 whitespace-nowrap shrink-0 transition-colors hover:bg-slate-200/60 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Categories</span>
            </button>

            {!isFirstQuestion && (
              <button
                type="button"
                onClick={handlePrevious}
                className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-sm font-medium text-slate-700 whitespace-nowrap shrink-0 transition-colors hover:border-sky-300 hover:bg-sky-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Prev</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:hidden">
            <label className="sr-only" htmlFor="quiz-voice-select-mobile">
              Voiceover
            </label>
            <select
              id="quiz-voice-select-mobile"
              value={voiceId}
              onChange={(event) => {
                const next = event.target.value;
                if (isValidVoiceId(next)) {
                  unlockAudioPlayback();
                  stopSpeech();
                  setActiveAudioSlot(null);
                  setActiveAudioStatus('idle');
                  setAudioError(null);
                  onChangeVoice(next);
                }
              }}
              className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
            >
              {VOICE_OPTIONS.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => {
                unlockAudioPlayback();
                stopSpeech();
                setActiveAudioSlot(null);
                setActiveAudioStatus('idle');
                onChangeSpeed(speed === 'normal' ? 'slow' : 'normal');
              }}
              className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 whitespace-nowrap shrink-0 transition-colors hover:border-sky-300 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
              aria-label={`Switch speech speed. Currently ${speed}`}
            >
              <Volume2 className="h-3.5 w-3.5 text-sky-600" aria-hidden="true" />
              <span>{speed === 'slow' ? 'Slow' : 'Normal'}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-0.5 text-xs text-slate-600 tabular-nums sm:text-sm">
          {playerName && (
            <>
              <span className="font-semibold text-slate-900">{playerName}</span>
              <span aria-hidden="true">·</span>
            </>
          )}
          <span className="font-medium text-slate-700">{category.name}</span>
          <span aria-hidden="true">·</span>
          <span>
            {currentIndex + 1} / {totalQuestions}
          </span>
          <span aria-hidden="true">·</span>
          <span>Score {score}</span>
        </div>

        <div className="hidden items-center gap-2 sm:flex">
          <label className="sr-only" htmlFor="quiz-voice-select">
            Voiceover
          </label>
          <select
            id="quiz-voice-select"
            value={voiceId}
            onChange={(event) => {
              const next = event.target.value;
              if (isValidVoiceId(next)) {
                unlockAudioPlayback();
                stopSpeech();
                setActiveAudioSlot(null);
                setActiveAudioStatus('idle');
                setAudioError(null);
                onChangeVoice(next);
              }
            }}
            className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
          >
            {VOICE_OPTIONS.map((option) => (
              <option key={option.id} value={option.id}>
                Voice: {option.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => {
              unlockAudioPlayback();
              stopSpeech();
              setActiveAudioSlot(null);
              setActiveAudioStatus('idle');
              onChangeSpeed(speed === 'normal' ? 'slow' : 'normal');
            }}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 whitespace-nowrap shrink-0 transition-colors hover:border-sky-300 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
            aria-label={`Switch speech speed. Currently ${speed}`}
          >
            <Volume2 className="h-4 w-4 text-sky-600" aria-hidden="true" />
            <span>{speed === 'slow' ? 'Slow' : 'Normal'}</span>
          </button>
        </div>
      </div>

      <div
        className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-200/80 sm:mt-4 sm:h-2.5"
        role="progressbar"
        aria-valuenow={answeredCount}
        aria-valuemin={0}
        aria-valuemax={totalQuestions}
        aria-label="Quiz progress"
      >
        <div
          className="h-full rounded-full bg-sky-600 transition-transform duration-300 ease-out"
          style={{
            transform: `scaleX(${Math.max(0.03, progressPercent / 100)})`,
            transformOrigin: 'left',
          }}
        />
      </div>

      {!speechSupported && (
        <div
          role="alert"
          className="mx-auto mt-3 flex max-w-2xl items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-left text-sm text-amber-900"
        >
          <AlertCircle className="h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
          <span>
            This browser does not support built-in speech audio. Please open the quiz
            in Chrome, Safari, or Edge on your phone or computer.
          </span>
        </div>
      )}

      <section
        className="mx-auto mt-5 flex max-w-2xl flex-row items-center justify-center gap-4 sm:mt-8 sm:gap-8"
        aria-live="polite"
      >
        <ObjectPicture
          wordKey={question.indonesian}
          alt={question.indonesian}
          size="lg"
        />

        <div className="min-w-0 text-left">
          <p className="font-display text-sm font-medium text-slate-600 sm:text-lg">
            What is
          </p>
          <h1 className="font-display text-3xl font-bold leading-tight tracking-tight text-slate-900 sm:text-5xl [text-wrap:balance]">
            {question.indonesian}
          </h1>
          <p className="font-display text-sm font-medium text-slate-600 sm:text-lg">
            in English?
          </p>

          <button
            type="button"
            onClick={() => {
              unlockAudioPlayback();
              playQuestionAudio(question.indonesian, false);
            }}
            className={`mt-2.5 inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sky-200 sm:mt-4 sm:px-4 sm:text-sm ${
              isQuestionPlaying || isQuestionLoading
                ? 'border-sky-400 bg-sky-50 text-sky-800'
                : 'border-slate-200 bg-white text-slate-700 hover:border-sky-300 hover:bg-sky-50'
            }`}
          >
            {isQuestionLoading ? (
              <Loader2 className="h-4 w-4 animate-spin text-sky-700" aria-hidden="true" />
            ) : isQuestionPlaying ? (
              <SoundWave className="h-3.5 gap-0.5 text-sky-600" barClassName="w-1 bg-sky-600" />
            ) : (
              <RotateCcw className="h-3.5 w-3.5 text-sky-700 sm:h-4 sm:w-4" aria-hidden="true" />
            )}
            <span>
              {isQuestionPlaying ? 'Reading...' : 'Replay Question'}
            </span>
          </button>
        </div>
      </section>

      <p className="mt-4 text-center text-xs text-slate-500 sm:mt-5 sm:text-sm">
        {submitted
          ? 'Tap any speaker button to hear and compare the English words.'
          : 'Tap each speaker button to listen. Choose the matching English sound.'}
      </p>

      {audioError && (
        <div
          role="alert"
          className="mx-auto mt-3 flex max-w-2xl items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-left text-sm text-amber-900"
        >
          <AlertCircle className="h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
          <span>{audioError}</span>
        </div>
      )}

      <section
        className="mx-auto mt-3.5 grid max-w-2xl grid-cols-2 gap-3 sm:mt-6 sm:gap-5"
        aria-label="Audio answer options"
      >
        {question.options.map((option, idx) => {
          const letter = OPTION_LETTERS[idx];
          const palette = LETTER_PALETTES[letter];
          const isSelected = activeSelectedLetter === option.letter;
          const isLoading =
            activeAudioSlot === option.letter && activeAudioStatus === 'loading';
          const isPlaying =
            activeAudioSlot === option.letter && activeAudioStatus === 'playing';
          const isBusy = isLoading || isPlaying;
          const hasHeard = heardLetters.includes(option.letter);

          let cardClass =
            'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70';
          let circleClass = isBusy ? palette.circleActive : palette.circleIdle;
          let statusLabel = hasHeard ? 'Heard' : 'Listen';
          let statusIcon: 'check' | 'none' | 'correct' | 'wrong' = hasHeard ? 'check' : 'none';

          if (!submitted && isSelected) {
            cardClass = `${palette.selectedBorder} ${palette.selectedBg}`;
            circleClass = palette.circleActive;
            statusLabel = isLoading ? 'Loading...' : isPlaying ? 'Playing...' : 'Selected';
            statusIcon = isBusy ? 'none' : 'check';
          } else if (!submitted && isBusy) {
            circleClass = palette.circleActive;
            statusLabel = isLoading ? 'Loading...' : 'Playing...';
          }

          if (submitted) {
            if (option.isCorrect) {
              cardClass = 'border-emerald-500 bg-emerald-50/90 ring-2 ring-emerald-200';
              circleClass = 'bg-emerald-600 text-white border-emerald-600';
              statusLabel = 'Correct';
              statusIcon = 'correct';
            } else if (isSelected && !option.isCorrect) {
              cardClass = 'border-rose-400 bg-rose-50/80 ring-2 ring-rose-200';
              circleClass = 'bg-rose-600 text-white border-rose-600';
              statusLabel = 'Your pick';
              statusIcon = 'wrong';
            } else {
              cardClass = 'border-slate-200 bg-white/80 hover:bg-white';
              circleClass = isBusy
                ? palette.circleActive
                : 'bg-slate-100 text-slate-600 border-slate-200';
              statusLabel = isLoading ? 'Loading...' : isPlaying ? 'Playing...' : 'Hear';
              statusIcon = 'none';
            }
          }

          const accessibleLabel = submitted
            ? `Option ${option.letter}: ${option.word}. Tap to hear English pronunciation.`
            : `Option ${option.letter}. Tap to listen and select.`;

          return (
            <button
              key={`${question.id}-${option.letter}`}
              type="button"
              onClick={() => playOptionAudio(option)}
              aria-label={accessibleLabel}
              aria-pressed={!submitted ? isSelected : undefined}
              className={`group relative flex min-h-[132px] flex-col items-center justify-between rounded-3xl border-2 p-3.5 text-center shadow-[0_4px_0_rgba(15,23,42,0.06)] transition-all duration-150 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sky-300 active:translate-y-0.5 active:shadow-[0_2px_0_rgba(15,23,42,0.06)] sm:min-h-[176px] sm:p-5 md:min-h-[192px] md:p-6 ${cardClass}`}
            >
              <div className="flex w-full items-center justify-between gap-1">
                <span
                  className={`font-display text-xl font-bold leading-none sm:text-3xl ${
                    submitted && option.isCorrect
                      ? 'text-emerald-700'
                      : submitted && isSelected && !option.isCorrect
                        ? 'text-rose-700'
                        : palette.badgeText
                  }`}
                >
                  {option.letter}.
                </span>

                <span
                  className={`inline-flex items-center gap-1 text-[11px] font-semibold sm:text-sm ${
                    submitted && option.isCorrect
                      ? 'text-emerald-800'
                      : submitted && isSelected && !option.isCorrect
                        ? 'text-rose-800'
                        : !submitted && isSelected
                          ? 'text-slate-900'
                          : 'text-slate-500'
                  }`}
                >
                  {statusIcon === 'correct' && (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700 sm:h-4 sm:w-4" aria-hidden="true" />
                  )}
                  {statusIcon === 'wrong' && (
                    <XCircle className="h-3.5 w-3.5 text-rose-700 sm:h-4 sm:w-4" aria-hidden="true" />
                  )}
                  {statusIcon === 'check' && (
                    <Check className="h-3.5 w-3.5 text-slate-700 sm:h-4 sm:w-4" aria-hidden="true" />
                  )}
                  <span className="whitespace-nowrap">{statusLabel}</span>
                </span>
              </div>

              <div
                className={`my-1.5 flex h-14 w-14 items-center justify-center rounded-full border-2 transition-transform duration-150 group-hover:scale-105 sm:my-2 sm:h-20 sm:w-20 ${circleClass}`}
                aria-hidden="true"
              >
                {isLoading ? (
                  <Loader2 className="h-7 w-7 animate-spin sm:h-9 sm:w-9" />
                ) : isPlaying ? (
                  <SoundWave className="h-6 gap-1 sm:h-8" barClassName={`w-1.5 ${palette.waveBar}`} />
                ) : (
                  <Volume2 className="h-7 w-7 sm:h-10 sm:w-10" strokeWidth={2.2} />
                )}
              </div>

              <div className="min-h-[22px] w-full sm:min-h-[28px]">
                {submitted ? (
                  <span className="font-display block truncate text-base font-bold text-slate-900 sm:text-xl">
                    {option.word}
                  </span>
                ) : (
                  <span className="block text-xs font-medium text-slate-500 sm:text-sm">
                    {isLoading ? 'Loading...' : isPlaying ? 'Listening...' : 'Speaker'}
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </section>

      <div className="mx-auto mt-5 max-w-2xl sm:mt-8">
        {!submitted ? (
          <div className="flex flex-col items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={handleSubmit}
              disabled={!selectedLetter}
              className="inline-flex min-h-[54px] w-full items-center justify-center gap-2.5 rounded-2xl bg-sky-600 px-6 py-3.5 font-display text-lg font-semibold text-white shadow-[0_4px_0_rgba(3,105,161,0.45)] transition-all duration-150 hover:bg-sky-700 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sky-300 active:translate-y-0.5 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 disabled:shadow-none sm:min-h-[58px] sm:max-w-md sm:px-8 sm:py-4"
            >
              <span>
                {selectedLetter
                  ? `Submit Answer (${selectedLetter})`
                  : 'Submit Answer'}
              </span>
            </button>
            <p className="text-center text-xs text-slate-500 sm:text-sm">
              Listened to {heardLetters.length} of 4 speaker buttons
            </p>
          </div>
        ) : (
          <div
            role="status"
            aria-live="polite"
            className={`rounded-3xl border-2 p-6 sm:p-7 ${
              isCorrectAnswer
                ? 'border-emerald-200 bg-emerald-50/90'
                : 'border-amber-200 bg-amber-50/90'
            }`}
          >
            <div className="flex items-start gap-4 text-left">
              {isCorrectAnswer ? (
                <CheckCircle2
                  className="mt-0.5 h-9 w-9 shrink-0 text-emerald-700"
                  aria-hidden="true"
                />
              ) : (
                <XCircle
                  className="mt-0.5 h-9 w-9 shrink-0 text-amber-700"
                  aria-hidden="true"
                />
              )}

              <div className="min-w-0 flex-1">
                <div
                  className={`font-display text-xl font-bold ${
                    isCorrectAnswer ? 'text-emerald-900' : 'text-amber-950'
                  }`}
                >
                  {isCorrectAnswer ? 'Correct!' : 'Not quite right'} · {encouragement}
                  {playerName ? ` (${playerName})` : ''}
                </div>

                <p className="mt-1.5 text-base text-slate-800">
                  {!isCorrectAnswer && currentRecord ? (
                    <>
                      You picked{' '}
                      <span className="font-semibold text-rose-800">
                        {currentRecord.selectedWord}
                      </span>{' '}
                      (Speaker {currentRecord.selectedLetter}), and{' '}
                    </>
                  ) : null}
                  <span className="font-semibold text-slate-900">
                    {question.indonesian}
                  </span>{' '}
                  in English is{' '}
                  <span className="font-display text-xl font-bold text-slate-950">
                    {question.correctEnglish}
                  </span>{' '}
                  <span className="text-sm text-slate-600">
                    (Speaker {question.correctLetter})
                  </span>
                </p>

                {feedbackDetails && (
                  <p className="mt-2 text-sm text-slate-700">
                    {feedbackDetails.coachingNote}
                  </p>
                )}
              </div>
            </div>

            <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-2.5">
                {feedbackDetails && (
                  <button
                    type="button"
                    onClick={() => {
                      unlockAudioPlayback();
                      playSpokenFeedback(feedbackDetails.spokenText);
                    }}
                    className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-900 whitespace-nowrap transition-colors hover:border-sky-400 hover:bg-sky-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
                  >
                    {isFeedbackLoading ? (
                      <Loader2 className="h-4 w-4 animate-spin text-sky-600" aria-hidden="true" />
                    ) : isFeedbackPlaying ? (
                      <SoundWave className="h-4 gap-0.5 text-sky-600" barClassName="w-1 bg-sky-600" />
                    ) : (
                      <Volume2 className="h-4 w-4 text-sky-700" aria-hidden="true" />
                    )}
                    <span>
                      {isFeedbackLoading
                        ? 'Loading...'
                        : isFeedbackPlaying
                          ? 'Speaking...'
                          : 'Replay Feedback'}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => playCorrectRevealAudio(question.correctEnglish)}
                  className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-900 whitespace-nowrap transition-colors hover:border-sky-400 hover:bg-sky-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
                >
                  {isRevealLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin text-sky-600" aria-hidden="true" />
                  ) : isRevealPlaying ? (
                    <SoundWave className="h-4 gap-0.5 text-sky-600" barClassName="w-1 bg-sky-600" />
                  ) : (
                    <RotateCcw className="h-4 w-4 text-sky-700" aria-hidden="true" />
                  )}
                  <span>{isRevealLoading ? 'Loading...' : 'Play Word'}</span>
                </button>
              </div>

              <button
                type="button"
                onClick={handleNext}
                className="inline-flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-slate-900 px-8 py-3.5 font-display text-lg font-semibold text-white whitespace-nowrap transition-all hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sky-300 active:translate-y-0.5 sm:w-auto"
              >
                <span>{isLastQuestion ? 'See Results' : 'Next Question'}</span>
                <ArrowRight className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
