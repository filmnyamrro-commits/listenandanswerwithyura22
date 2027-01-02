export type VoiceId = 'male' | 'female' | 'boy' | 'girl' | 'elderly';

export interface VoiceOption {
  id: VoiceId;
  label: string;
  description: string;
  samplePhrase: string;
}

export const VOICE_OPTIONS: ReadonlyArray<VoiceOption> = [
  {
    id: 'female',
    label: 'Female',
    description: 'Adult woman',
    samplePhrase: 'Hello! Let us listen together.',
  },
  {
    id: 'male',
    label: 'Male',
    description: 'Adult man',
    samplePhrase: 'Hello! Ready to listen closely?',
  },
  {
    id: 'boy',
    label: 'Boy',
    description: 'Young boy child',
    samplePhrase: 'Hi there! Let us play!',
  },
  {
    id: 'girl',
    label: 'Girl',
    description: 'Young girl child',
    samplePhrase: 'Hi friend! Listen carefully!',
  },
  {
    id: 'elderly',
    label: 'Elderly',
    description: 'Grandpa voice',
    samplePhrase: 'Hello dear! Listen gently.',
  },
];

export const DEFAULT_VOICE_ID: VoiceId = 'female';

export function isValidVoiceId(value: unknown): value is VoiceId {
  return (
    value === 'male' ||
    value === 'female' ||
    value === 'boy' ||
    value === 'girl' ||
    value === 'elderly'
  );
}

export function getVoiceOption(id: VoiceId): VoiceOption {
  return VOICE_OPTIONS.find((voice) => voice.id === id) ?? VOICE_OPTIONS[0];
}
