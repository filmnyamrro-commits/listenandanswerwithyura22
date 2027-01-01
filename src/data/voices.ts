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
    description: 'Warm woman teacher',
    samplePhrase: 'Hello! Let us listen together.',
  },
  {
    id: 'male',
    label: 'Male',
    description: 'Clear man teacher',
    samplePhrase: 'Hello! Ready to listen closely?',
  },
  {
    id: 'boy',
    label: 'Boy',
    description: 'Cheerful young boy',
    samplePhrase: 'Hi there! Let us play!',
  },
  {
    id: 'girl',
    label: 'Girl',
    description: 'Bright young girl',
    samplePhrase: 'Hi friend! Listen carefully!',
  },
  {
    id: 'elderly',
    label: 'Elderly',
    description: 'Gentle grandparent',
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
