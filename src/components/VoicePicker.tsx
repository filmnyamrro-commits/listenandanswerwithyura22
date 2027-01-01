import { Loader2, Volume2 } from 'lucide-react';
import { VOICE_OPTIONS, type VoiceId } from '../data/voices';
import { SoundWave } from './SoundWave';

interface VoicePickerProps {
  selectedVoiceId: VoiceId;
  activeVoiceState: { id: VoiceId | null; status: 'idle' | 'loading' | 'playing' };
  onSelectVoice: (voiceId: VoiceId, preview: boolean) => void;
}

const VOICE_ACCENTS: Record<
  VoiceId,
  { activeBorder: string; activeBg: string; activeText: string; bar: string }
> = {
  female: {
    activeBorder: 'border-sky-500 ring-2 ring-sky-200',
    activeBg: 'bg-sky-50/80',
    activeText: 'text-sky-700',
    bar: 'bg-sky-600',
  },
  male: {
    activeBorder: 'border-indigo-500 ring-2 ring-indigo-200',
    activeBg: 'bg-indigo-50/80',
    activeText: 'text-indigo-700',
    bar: 'bg-indigo-600',
  },
  boy: {
    activeBorder: 'border-teal-500 ring-2 ring-teal-200',
    activeBg: 'bg-teal-50/80',
    activeText: 'text-teal-700',
    bar: 'bg-teal-600',
  },
  girl: {
    activeBorder: 'border-rose-500 ring-2 ring-rose-200',
    activeBg: 'bg-rose-50/80',
    activeText: 'text-rose-700',
    bar: 'bg-rose-600',
  },
  elderly: {
    activeBorder: 'border-amber-500 ring-2 ring-amber-200',
    activeBg: 'bg-amber-50/80',
    activeText: 'text-amber-700',
    bar: 'bg-amber-600',
  },
};

export function VoicePicker({
  selectedVoiceId,
  activeVoiceState,
  onSelectVoice,
}: VoicePickerProps) {
  return (
    <div role="radiogroup" aria-label="Choose voiceover">
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-5">
        {VOICE_OPTIONS.map((voice, index) => {
          const isSelected = selectedVoiceId === voice.id;
          const isLoading =
            activeVoiceState.id === voice.id && activeVoiceState.status === 'loading';
          const isPlaying =
            activeVoiceState.id === voice.id && activeVoiceState.status === 'playing';
          const accent = VOICE_ACCENTS[voice.id];
          const isLastOddItem = index === VOICE_OPTIONS.length - 1;

          return (
            <button
              key={voice.id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => onSelectVoice(voice.id, true)}
              className={`group flex min-h-[76px] flex-col items-start justify-between rounded-2xl border-2 px-3.5 py-3 text-left transition-all duration-150 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sky-300 active:translate-y-px sm:min-h-[86px] sm:px-4 sm:py-3.5 ${
                isLastOddItem ? 'col-span-2 sm:col-span-1' : ''
              } ${
                isSelected
                  ? `${accent.activeBorder} ${accent.activeBg}`
                  : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70'
              }`}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span
                  className={`font-display text-base font-bold ${
                    isSelected ? accent.activeText : 'text-slate-900'
                  }`}
                >
                  {voice.label}
                </span>

                <span className="flex h-5 w-5 items-center justify-center shrink-0" aria-hidden="true">
                  {isLoading ? (
                    <Loader2 className={`h-4 w-4 animate-spin ${accent.activeText}`} />
                  ) : isPlaying ? (
                    <SoundWave className="h-3.5 gap-0.5" barClassName={`w-0.5 ${accent.bar}`} />
                  ) : (
                    <Volume2
                      className={`h-4 w-4 transition-colors ${
                        isSelected
                          ? accent.activeText
                          : 'text-slate-400 group-hover:text-slate-700'
                      }`}
                    />
                  )}
                </span>
              </div>

              <span className="mt-1.5 text-xs font-medium text-slate-600">
                {isLoading ? 'Loading voice...' : isPlaying ? 'Speaking...' : voice.description}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
