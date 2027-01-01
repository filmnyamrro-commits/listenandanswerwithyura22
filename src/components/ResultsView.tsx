import { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Home,
  Loader2,
  RotateCcw,
  Volume2,
  XCircle,
} from 'lucide-react';
import type { Category } from '../data/vocabulary';
import { getVoiceOption, type VoiceId } from '../data/voices';
import { analyzeQuizPerformance, type GradeInfo } from '../lib/grading';
import { speakEnglish, type SpeechSpeed } from '../lib/speech';
import type { AnsweredRecord } from './QuizStage';
import { ObjectPicture } from './ObjectPicture';
import { SoundWave } from './SoundWave';

interface ResultsViewProps {
  playerName: string;
  category: Category;
  records: AnsweredRecord[];
  bestScore: number;
  speed: SpeechSpeed;
  voiceId: VoiceId;
  onPlayAgain: () => void;
  onGoHome: () => void;
}

const GRADE_STYLES: Record<
  GradeInfo['tone'],
  { box: string; letter: string; remark: string }
> = {
  excellent: {
    box: 'border-emerald-200 bg-emerald-50',
    letter: 'text-emerald-700',
    remark: 'text-emerald-900',
  },
  good: {
    box: 'border-sky-200 bg-sky-50',
    letter: 'text-sky-700',
    remark: 'text-sky-900',
  },
  fair: {
    box: 'border-amber-200 bg-amber-50',
    letter: 'text-amber-700',
    remark: 'text-amber-950',
  },
  'needs-practice': {
    box: 'border-rose-200 bg-rose-50',
    letter: 'text-rose-700',
    remark: 'text-rose-950',
  },
};

export function ResultsView({
  playerName,
  category,
  records,
  bestScore,
  speed,
  voiceId,
  onPlayAgain,
  onGoHome,
}: ResultsViewProps) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [activeStatus, setActiveStatus] = useState<'idle' | 'loading' | 'playing'>('idle');
  const [audioError, setAudioError] = useState<string | null>(null);
  const [reviewFilter, setReviewFilter] = useState<'all' | 'missed'>('all');

  const analysis = useMemo(
    () => analyzeQuizPerformance(category.id, records),
    [category.id, records]
  );

  const total = records.length;
  const correctCount = total - analysis.missedRecords.length;
  const voice = getVoiceOption(voiceId);
  const gradeStyle = GRADE_STYLES[analysis.grade.tone];
  const displayName = playerName.trim() || 'Listener';

  const visibleRecords =
    reviewFilter === 'missed' ? analysis.missedRecords : records;

  const handleReplayWord = (id: string, word: string) => {
    setAudioError(null);
    speakEnglish(word, voiceId, speed, {
      onLoading: () => {
        setActiveId(id);
        setActiveStatus('loading');
      },
      onStart: () => {
        setActiveId(id);
        setActiveStatus('playing');
      },
      onEnd: () => {
        setActiveId((current) => (current === id ? null : current));
        setActiveStatus('idle');
      },
      onError: (message) => {
        setActiveId((current) => (current === id ? null : current));
        setActiveStatus('idle');
        setAudioError(message);
      },
    });
  };

  return (
    <main className="mx-auto w-full max-w-4xl px-4 pb-12 pt-6 sm:px-8 sm:pb-16 sm:pt-12">
      <section className="rounded-3xl border border-slate-200 bg-white p-5 text-center shadow-[0_4px_0_rgba(15,23,42,0.04)] sm:p-10">
        <p className="text-sm font-semibold text-sky-700">
          {category.name} report · {voice.label} voice
        </p>
        <h1 className="font-display mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-5xl [text-wrap:balance]">
          {displayName}, {analysis.grade.remark}
        </h1>
        <p className="mx-auto mt-2.5 max-w-xl text-sm text-slate-600 sm:mt-3 sm:text-base">
          {analysis.grade.encouragement}
        </p>

        <div className="mt-8 flex flex-col items-center justify-center gap-6 sm:flex-row sm:gap-10">
          <div
            className={`flex h-28 w-28 flex-col items-center justify-center rounded-3xl border-2 sm:h-32 sm:w-32 ${gradeStyle.box}`}
            aria-label={`Grade ${analysis.grade.letter}`}
          >
            <span className="text-xs font-semibold text-slate-600">Grade</span>
            <span
              className={`font-display text-5xl font-bold leading-none sm:text-6xl ${gradeStyle.letter}`}
            >
              {analysis.grade.letter}
            </span>
          </div>

          <div className="flex flex-wrap items-baseline justify-center gap-x-8 gap-y-4 tabular-nums">
            <div className="text-center sm:text-left">
              <span className="font-display text-4xl font-bold text-slate-900 sm:text-5xl">
                {correctCount}
              </span>
              <span className="font-display text-2xl font-semibold text-slate-400">
                {' '}
                / {total}
              </span>
              <p className="mt-1 text-sm text-slate-500">Correct answers</p>
            </div>

            <div className="text-center sm:text-left">
              <span className="font-display text-4xl font-bold text-sky-700 sm:text-5xl">
                {analysis.percentage}%
              </span>
              <p className="mt-1 text-sm text-slate-500">Accuracy</p>
            </div>

            <div className="text-center sm:text-left">
              <span className="font-display text-4xl font-bold text-slate-900 sm:text-5xl">
                {bestScore}/{total}
              </span>
              <p className="mt-1 text-sm text-slate-500">Best score</p>
            </div>
          </div>
        </div>

        <div className="mt-9 flex flex-col justify-center gap-3 sm:flex-row">
          <button
            type="button"
            onClick={onPlayAgain}
            className="inline-flex min-h-[54px] items-center justify-center gap-2 rounded-2xl bg-sky-600 px-8 py-3.5 font-display text-lg font-semibold text-white whitespace-nowrap shadow-[0_4px_0_rgba(3,105,161,0.4)] transition-all hover:bg-sky-700 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sky-300 active:translate-y-0.5"
          >
            <RotateCcw className="h-5 w-5" aria-hidden="true" />
            <span>Play Again</span>
          </button>

          <button
            type="button"
            onClick={onGoHome}
            className="inline-flex min-h-[54px] items-center justify-center gap-2 rounded-2xl border border-slate-300 bg-white px-8 py-3.5 font-display text-lg font-semibold text-slate-900 whitespace-nowrap transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sky-300"
          >
            <Home className="h-5 w-5" aria-hidden="true" />
            <span>Choose Category</span>
          </button>
        </div>
      </section>

      <section className="mt-10" aria-labelledby="feedback-heading">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="feedback-heading" className="font-display text-xl font-semibold text-slate-900">
            Feedback & parts to improve
          </h2>
          <p className="text-sm text-slate-500">
            Based on {displayName}&apos;s answers in {category.name}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-7">
          <div className="space-y-4">
            {analysis.subtopics.map((topic) => (
              <div key={topic.name} className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <div className="flex items-center gap-2">
                    {topic.needsImprovement ? (
                      <AlertTriangle
                        className="h-4 w-4 shrink-0 text-amber-600"
                        aria-hidden="true"
                      />
                    ) : (
                      <CheckCircle2
                        className="h-4 w-4 shrink-0 text-emerald-600"
                        aria-hidden="true"
                      />
                    )}
                    <span className="font-semibold text-slate-900">{topic.name}</span>
                    <span className="text-slate-400" aria-hidden="true">
                      ·
                    </span>
                    <span
                      className={`text-xs font-semibold ${
                        topic.needsImprovement ? 'text-amber-700' : 'text-emerald-700'
                      }`}
                    >
                      {topic.needsImprovement ? 'Needs improvement' : 'Strong'}
                    </span>
                  </div>

                  <span className="font-medium text-slate-700 tabular-nums">
                    {topic.correct} / {topic.total} ({topic.percentage}%)
                  </span>
                </div>

                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full transition-transform duration-300 ${
                      topic.needsImprovement ? 'bg-amber-500' : 'bg-emerald-500'
                    }`}
                    style={{
                      transform: `scaleX(${Math.max(0.03, topic.percentage / 100)})`,
                      transformOrigin: 'left',
                    }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="mt-6 border-t border-slate-100 pt-5">
            <h3 className="font-display text-base font-semibold text-slate-900">
              How to improve next time
            </h3>
            <ul className="mt-3 space-y-2.5 text-sm leading-relaxed text-slate-700">
              {analysis.tips.map((tip, index) => (
                <li key={index} className="flex items-start gap-2.5">
                  <span
                    className="font-display font-semibold text-sky-700 tabular-nums"
                    aria-hidden="true"
                  >
                    {index + 1}.
                  </span>
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="mt-10" aria-labelledby="review-heading">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="review-heading" className="font-display text-xl font-semibold text-slate-900">
              Review words
            </h2>
            <p className="text-sm text-slate-500">
              Tap any speaker button to hear the word again
            </p>
          </div>

          {analysis.missedRecords.length > 0 && (
            <div
              className="inline-flex items-center rounded-xl border border-slate-200 bg-white p-1"
              role="group"
              aria-label="Filter word review"
            >
              <button
                type="button"
                onClick={() => setReviewFilter('all')}
                className={`min-h-[36px] rounded-lg px-3.5 py-1 text-sm font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
                  reviewFilter === 'all'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All ({total})
              </button>
              <button
                type="button"
                onClick={() => setReviewFilter('missed')}
                className={`min-h-[36px] rounded-lg px-3.5 py-1 text-sm font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
                  reviewFilter === 'missed'
                    ? 'bg-amber-600 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Needs practice ({analysis.missedRecords.length})
              </button>
            </div>
          )}
        </div>

        {audioError && (
          <div
            role="alert"
            className="mb-4 flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-left text-sm text-amber-900"
          >
            <AlertCircle className="h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
            <span>{audioError}</span>
          </div>
        )}

        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <ul className="divide-y divide-slate-100">
            {visibleRecords.map((record) => {
              const isLoading = activeId === record.question.id && activeStatus === 'loading';
              const isPlaying = activeId === record.question.id && activeStatus === 'playing';
              return (
                <li
                  key={record.question.id}
                  className="flex items-center justify-between gap-4 px-5 py-3.5 sm:px-6"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    {record.isCorrect ? (
                      <CheckCircle2
                        className="h-5 w-5 shrink-0 text-emerald-600"
                        aria-label="Correct"
                      />
                    ) : (
                      <XCircle
                        className="h-5 w-5 shrink-0 text-amber-600"
                        aria-label="Needs practice"
                      />
                    )}

                    <ObjectPicture
                      wordKey={record.question.indonesian}
                      alt={record.question.correctEnglish}
                      size="sm"
                    />

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                        <span className="font-semibold text-slate-900">
                          {record.question.indonesian}
                        </span>
                        <span className="text-slate-300" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-display text-lg font-semibold text-sky-800">
                          {record.question.correctEnglish}
                        </span>
                      </div>
                      {!record.isCorrect && record.selectedWord && (
                        <p className="text-xs text-slate-500">
                          You picked {record.selectedWord} (Speaker {record.selectedLetter})
                          {record.heardCount < 4
                            ? ` · Listened to ${record.heardCount} of 4 speakers`
                            : ''}
                        </p>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      handleReplayWord(record.question.id, record.question.correctEnglish)
                    }
                    aria-label={`Listen to ${record.question.correctEnglish}`}
                    className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-700 transition-colors hover:border-sky-300 hover:bg-sky-50 hover:text-sky-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
                  >
                    {isLoading ? (
                      <Loader2 className="h-4 w-4 animate-spin text-sky-600" aria-hidden="true" />
                    ) : isPlaying ? (
                      <SoundWave className="h-4 gap-0.5" barClassName="w-0.5 bg-sky-600" />
                    ) : (
                      <Volume2 className="h-5 w-5" aria-hidden="true" />
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </section>
    </main>
  );
}
