interface ObjectPictureProps {
  wordKey: string;
  alt: string;
  size?: 'lg' | 'sm';
}

const COLOR_SWATCHES: Record<string, { bg: string; border: string }> = {
  MERAH: { bg: '#EF4444', border: '#DC2626' },
  BIRU: { bg: '#2563EB', border: '#1D4ED8' },
  KUNING: { bg: '#FACC15', border: '#EAB308' },
  HIJAU: { bg: '#22C55E', border: '#16A34A' },
  PUTIH: { bg: '#FFFFFF', border: '#CBD5E1' },
  HITAM: { bg: '#1E293B', border: '#0F172A' },
  UNGU: { bg: '#9333EA', border: '#7E22CE' },
};

const OBJECT_EMOJI: Record<string, string> = {
  // Animals
  GAJAH: '🐘',
  KUCING: '🐈',
  ANJING: '🐕',
  SINGA: '🦁',
  HARIMAU: '🐯',
  BURUNG: '🐦',
  IKAN: '🐟',
  KELINCI: '🐇',
  MONYET: '🐒',
  SAPI: '🐄',
  KUDA: '🐎',
  BEBEK: '🦆',
  AYAM: '🐓',
  KAMBING: '🐐',
  DOMBA: '🐑',
  BERUANG: '🐻',
  JERAPAH: '🦒',
  'KURA-KURA': '🐢',
  KATAK: '🐸',
  'KUPU-KUPU': '🦋',

  // Fruits & Food
  APEL: '🍎',
  PISANG: '🍌',
  JERUK: '🍊',
  MANGGA: '🥭',
  SEMANGKA: '🍉',
  ANGGUR: '🍇',
  NANAS: '🍍',
  STROBERI: '🍓',
  KELAPA: '🥥',
  MELON: '🍈',
  NASI: '🍚',
  ROTI: '🍞',
  TELUR: '🥚',
  SUSU: '🥛',
  AIR: '💧',
  KEJU: '🧀',
  KUE: '🎂',
  SUP: '🍲',
  WORTEL: '🥕',
  TOMAT: '🍅',

  // Daily Objects
  BUKU: '📖',
  PENSIL: '✏️',
  KURSI: '🪑',
  PINTU: '🚪',
  JENDELA: '🪟',
  LAMPU: '💡',
  JAM: '🕒',
  TAS: '🎒',
  SEPATU: '👟',
  TOPI: '🧢',
  BAJU: '👕',
  BOLA: '⚽',
  SENDOK: '🥄',
  GARPU: '🍴',
  PIRING: '🍽️',
  PAYUNG: '☂️',
  KUNCI: '🔑',

  // Nature
  MATAHARI: '☀️',
  BULAN: '🌙',
  BINTANG: '⭐',
  AWAN: '☁️',
  HUJAN: '🌧️',
  PELANGI: '🌈',
  POHON: '🌳',
  BUNGA: '🌸',
  DAUN: '🍃',
  GUNUNG: '⛰️',
  LAUT: '🌊',
  BATU: '🪨',
};

function CustomObjectSvg({ wordKey, className }: { wordKey: string; className: string }) {
  if (wordKey === 'MEJA') {
    return (
      <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
        <rect x="14" y="42" width="92" height="14" rx="5" fill="#D97706" />
        <rect x="18" y="46" width="84" height="5" rx="2.5" fill="#F59E0B" />
        <rect x="24" y="56" width="10" height="44" rx="3" fill="#B45309" />
        <rect x="86" y="56" width="10" height="44" rx="3" fill="#B45309" />
        <rect x="34" y="64" width="52" height="7" rx="2" fill="#92400E" />
      </svg>
    );
  }

  if (wordKey === 'GELAS') {
    return (
      <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
        <path
          d="M34 24 L86 24 L78 96 Q77 102 71 102 L49 102 Q43 102 42 96 Z"
          fill="#E0F2FE"
          stroke="#0284C7"
          strokeWidth="4"
          strokeLinejoin="round"
        />
        <path
          d="M39 54 L81 54 L76 94 Q75 98 70 98 L50 98 Q45 98 44 94 Z"
          fill="#7DD3FC"
          opacity="0.7"
        />
        <path d="M46 34 L49 82" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" opacity="0.85" />
      </svg>
    );
  }

  if (wordKey === 'SISIR') {
    return (
      <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
        <g transform="rotate(-32 60 60)">
          <rect x="16" y="42" width="88" height="18" rx="9" fill="#0284C7" />
          <rect x="22" y="46" width="76" height="4" rx="2" fill="#38BDF8" />
          {Array.from({ length: 11 }).map((_, idx) => (
            <rect
              key={idx}
              x={22 + idx * 7.2}
              y="58"
              width="3.6"
              height="24"
              rx="1.8"
              fill="#0369A1"
            />
          ))}
        </g>
      </svg>
    );
  }

  if (wordKey === 'SUNGAI') {
    return (
      <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
        <rect x="10" y="10" width="100" height="100" rx="20" fill="#DCFCE7" />
        <path
          d="M52 10 C42 36, 78 44, 62 68 C50 86, 68 98, 72 110 L42 110 C38 94, 24 84, 38 62 C52 40, 26 28, 34 10 Z"
          fill="#0EA5E9"
        />
        <path
          d="M44 26 C41 36, 56 46, 50 58"
          stroke="#BAE6FD"
          strokeWidth="3.5"
          strokeLinecap="round"
          fill="none"
        />
        <path
          d="M46 78 C43 86, 52 94, 54 102"
          stroke="#BAE6FD"
          strokeWidth="3.5"
          strokeLinecap="round"
          fill="none"
        />
        <circle cx="24" cy="30" r="8" fill="#16A34A" opacity="0.7" />
        <circle cx="94" cy="40" r="10" fill="#22C55E" opacity="0.7" />
        <circle cx="90" cy="84" r="9" fill="#16A34A" opacity="0.65" />
      </svg>
    );
  }

  return null;
}

export function ObjectPicture({ wordKey, alt, size = 'lg' }: ObjectPictureProps) {
  const key = wordKey.toUpperCase();
  const swatch = COLOR_SWATCHES[key];
  const emoji = OBJECT_EMOJI[key];
  const isCustomSvg =
    key === 'MEJA' || key === 'GELAS' || key === 'SISIR' || key === 'SUNGAI';

  const containerClass =
    size === 'lg'
      ? 'flex h-24 w-24 sm:h-32 sm:w-32 md:h-36 md:w-36 items-center justify-center rounded-3xl border-2 border-slate-200 bg-white shadow-[0_4px_0_rgba(15,23,42,0.05)] select-none shrink-0'
      : 'flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 select-none shrink-0';

  if (swatch) {
    const circleClass = size === 'lg' ? 'h-14 w-14 sm:h-20 sm:w-20 md:h-24 md:w-24' : 'h-6 w-6';
    return (
      <div className={containerClass} role="img" aria-label={alt}>
        <span
          className={`${circleClass} rounded-full border-4 shadow-inner`}
          style={{
            backgroundColor: swatch.bg,
            borderColor: swatch.border,
          }}
        />
      </div>
    );
  }

  if (isCustomSvg) {
    const svgClass = size === 'lg' ? 'h-18 w-18 sm:h-24 sm:w-24 md:h-28 md:w-28' : 'h-8 w-8';
    return (
      <div className={containerClass} role="img" aria-label={alt}>
        <CustomObjectSvg wordKey={key} className={svgClass} />
      </div>
    );
  }

  const textClass =
    size === 'lg' ? 'text-6xl leading-none sm:text-7xl md:text-8xl' : 'text-2xl leading-none';

  return (
    <div className={containerClass} role="img" aria-label={alt}>
      <span className={textClass}>{emoji ?? '🔊'}</span>
    </div>
  );
}
