interface SoundWaveProps {
  className?: string;
  barClassName?: string;
}

export function SoundWave({
  className = 'h-7 gap-1',
  barClassName = 'w-1.5 bg-current',
}: SoundWaveProps) {
  return (
    <span
      className={`inline-flex items-center justify-center ${className}`}
      aria-hidden="true"
    >
      <span className={`sound-bar h-full rounded-full ${barClassName}`} />
      <span className={`sound-bar sound-bar-delay-1 h-full rounded-full ${barClassName}`} />
      <span className={`sound-bar sound-bar-delay-2 h-full rounded-full ${barClassName}`} />
      <span className={`sound-bar sound-bar-delay-3 h-full rounded-full ${barClassName}`} />
      <span className={`sound-bar sound-bar-delay-4 h-full rounded-full ${barClassName}`} />
    </span>
  );
}
