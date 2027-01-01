import { useEffect, useRef, useState } from 'react';
import {
  buildQuizQuestions,
  CATEGORIES,
  getCategoryById,
  type CategoryId,
  type QuizQuestion,
} from './data/vocabulary';
import type { VoiceId } from './data/voices';
import { initSpeechVoices, stopSpeech, unlockAudioPlayback, type SpeechSpeed } from './lib/speech';
import {
  loadStoredState,
  recordCategoryResult,
  savePlayerName,
  saveSpeed,
  saveVoiceId,
} from './lib/storage';
import { CategoryHome } from './components/CategoryHome';
import { QuizStage, type AnsweredRecord } from './components/QuizStage';
import { ResultsView } from './components/ResultsView';

type Screen = 'home' | 'quiz' | 'results';

export default function App() {
  const [stored, setStored] = useState(() => loadStoredState());
  const [screen, setScreen] = useState<Screen>('home');
  const [activeCategoryId, setActiveCategoryId] = useState<CategoryId>('animals');
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [completedRecords, setCompletedRecords] = useState<AnsweredRecord[]>([]);
  const [quizRunKey, setQuizRunKey] = useState(0);
  const [nameError, setNameError] = useState<string | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    initSpeechVoices();
    return () => stopSpeech();
  }, []);

  const handleChangeName = (nextName: string) => {
    setStored((prev) => ({ ...prev, playerName: nextName }));
    savePlayerName(nextName);
    if (nameError && nextName.trim().length > 0) {
      setNameError(null);
    }
  };

  const handleChangeSpeed = (nextSpeed: SpeechSpeed) => {
    setStored((prev) => ({ ...prev, speed: nextSpeed }));
    saveSpeed(nextSpeed);
  };

  const handleChangeVoice = (nextVoiceId: VoiceId) => {
    setStored((prev) => ({ ...prev, voiceId: nextVoiceId }));
    saveVoiceId(nextVoiceId);
  };

  const handleStartCategory = (categoryId: CategoryId) => {
    const trimmedName = stored.playerName.trim();
    if (!trimmedName) {
      setNameError('Please type your name before starting the quiz.');
      setScreen('home');
      window.setTimeout(() => {
        nameInputRef.current?.focus();
        nameInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 40);
      return;
    }

    setNameError(null);
    unlockAudioPlayback();
    stopSpeech();
    setActiveCategoryId(categoryId);
    setQuestions(buildQuizQuestions(categoryId));
    setCompletedRecords([]);
    setQuizRunKey((prev) => prev + 1);
    setScreen('quiz');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleGoHome = () => {
    stopSpeech();
    setScreen('home');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleCompleteQuiz = (records: AnsweredRecord[]) => {
    const score = records.filter((item) => item.isCorrect).length;
    const updated = recordCategoryResult(activeCategoryId, score);
    setStored(updated);
    setCompletedRecords(records);
    setScreen('results');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const activeCategory = getCategoryById(activeCategoryId);
  const bestScore = stored.progress[activeCategoryId]?.bestScore ?? 0;

  return (
    <div className="min-h-dvh bg-[#F4F7FB] text-slate-900 pb-safe px-safe">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-sm pt-safe">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:h-16 sm:gap-8 sm:px-8">
          <button
            type="button"
            onClick={handleGoHome}
            className="font-display text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 rounded-md"
          >
            HearWord
          </button>

          <nav
            className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex"
            aria-label="Vocabulary categories"
          >
            {CATEGORIES.map((category) => (
              <button
                key={category.id}
                type="button"
                onClick={() => handleStartCategory(category.id)}
                className={`whitespace-nowrap shrink-0 transition-colors hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 rounded-sm ${
                  screen !== 'home' && activeCategoryId === category.id
                    ? 'font-semibold text-sky-700'
                    : ''
                }`}
              >
                {category.name}
              </button>
            ))}
          </nav>

          <button
            type="button"
            onClick={() => handleStartCategory(activeCategoryId)}
            className="min-h-[40px] rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white whitespace-nowrap shrink-0 transition-colors hover:bg-sky-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
          >
            Start Quiz
          </button>
        </div>
      </header>

      {screen === 'home' && (
        <CategoryHome
          playerName={stored.playerName}
          nameError={nameError}
          progress={stored.progress}
          speed={stored.speed}
          voiceId={stored.voiceId}
          onChangeName={handleChangeName}
          onChangeSpeed={handleChangeSpeed}
          onChangeVoice={handleChangeVoice}
          onStartCategory={handleStartCategory}
          nameInputRef={nameInputRef}
        />
      )}

      {screen === 'quiz' && (
        <QuizStage
          key={`${activeCategoryId}-${quizRunKey}`}
          playerName={stored.playerName.trim()}
          category={activeCategory}
          questions={questions}
          speed={stored.speed}
          voiceId={stored.voiceId}
          onChangeSpeed={handleChangeSpeed}
          onChangeVoice={handleChangeVoice}
          onExit={handleGoHome}
          onComplete={handleCompleteQuiz}
        />
      )}

      {screen === 'results' && (
        <ResultsView
          playerName={stored.playerName.trim()}
          category={activeCategory}
          records={completedRecords}
          bestScore={bestScore}
          speed={stored.speed}
          voiceId={stored.voiceId}
          onPlayAgain={() => handleStartCategory(activeCategoryId)}
          onGoHome={handleGoHome}
        />
      )}
    </div>
  );
}
