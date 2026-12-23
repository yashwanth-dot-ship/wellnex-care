interface RecoveryBloomProps {
  stage: number; // 0..4
  progressPct: number; // 0..100
  rankName: string;
}

export function RecoveryBloom({ stage, progressPct, rankName }: RecoveryBloomProps) {
  const safeStage = Math.max(0, Math.min(4, stage));
  const clampedPct = Math.max(0, Math.min(100, progressPct));

  return (
    <div className="relative flex flex-col items-center justify-center">
      <svg
        viewBox="0 0 220 180"
        className="w-full max-w-[230px] h-auto"
        role="img"
        aria-label={`Recovery Bloom illustration showing stage ${safeStage + 1} of 5 (${rankName})`}
      >
        <defs>
          <radialGradient id="bloomGlow" cx="50%" cy="55%" r="45%">
            <stop offset="0%" stopColor="#0F6A63" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#0F6A63" stopOpacity="0" />
          </radialGradient>
        </defs>

        <circle cx="110" cy="108" r={54 + safeStage * 6} fill="url(#bloomGlow)" />

        <path
          d="M66 138 Q68 164 110 164 Q152 164 154 138 Z"
          fill="#E8F3F1"
          stroke="#0F6A63"
          strokeWidth="1.5"
        />
        <ellipse cx="110" cy="138" rx="44" ry="7" fill="#D2E5E1" stroke="#0F6A63" strokeWidth="1.5" />
        <ellipse cx="110" cy="138" rx="34" ry="4" fill="#748D88" opacity="0.35" />

        <path
          d="M110 138 Q109 124 110 112"
          fill="none"
          stroke="#0F6A63"
          strokeWidth="3"
          strokeLinecap="round"
        />
        {safeStage === 0 && (
          <path d="M110 118 Q122 108 128 114 Q120 123 110 118 Z" fill="#257A4B" />
        )}

        {safeStage >= 1 && (
          <>
            <path d="M110 116 Q112 96 108 82" fill="none" stroke="#0F6A63" strokeWidth="2.8" strokeLinecap="round" />
            <path d="M110 116 Q90 104 82 110 Q90 126 110 116 Z" fill="#2E8B57" />
            <path d="M110 108 Q130 96 138 102 Q130 118 110 108 Z" fill="#0F6A63" />
          </>
        )}

        {safeStage >= 2 && (
          <>
            <path d="M109 96 Q92 80 78 72" fill="none" stroke="#0F6A63" strokeWidth="2" strokeLinecap="round" />
            <path d="M109 90 Q128 74 142 66" fill="none" stroke="#0F6A63" strokeWidth="2" strokeLinecap="round" />
            <path d="M78 72 Q62 66 64 56 Q78 58 78 72 Z" fill="#42A373" />
            <path d="M142 66 Q156 58 158 48 Q142 52 142 66 Z" fill="#257A4B" />
          </>
        )}

        {safeStage >= 3 && (
          <>
            <path d="M108 82 Q108 60 110 46" fill="none" stroke="#0F6A63" strokeWidth="2.2" strokeLinecap="round" />
            <circle cx="78" cy="70" r="6" fill="#0F6A63" opacity="0.88" />
            <circle cx="142" cy="64" r="6" fill="#0F6A63" opacity="0.88" />
            <circle cx="110" cy="44" r="7" fill="#D97706" opacity="0.85" />
          </>
        )}

        {safeStage >= 4 && (
          <g>
            {[0, 60, 120, 180, 240, 300].map((angle) => {
              const rad = (angle * Math.PI) / 180;
              const cx = 110 + Math.cos(rad) * 14;
              const cy = 44 + Math.sin(rad) * 14;
              return (
                <circle
                  key={angle}
                  cx={cx}
                  cy={cy}
                  r="8"
                  fill={angle % 120 === 0 ? '#0F6A63' : '#2E8B57'}
                  opacity="0.88"
                />
              );
            })}
            <circle cx="110" cy="44" r="7" fill="#F59E0B" />
            <path d="M90 58 Q96 52 102 58" fill="none" stroke="#E8F3F1" strokeWidth="1.5" strokeLinecap="round" />
            <path d="M118 58 Q124 52 130 58" fill="none" stroke="#E8F3F1" strokeWidth="1.5" strokeLinecap="round" />
          </g>
        )}

        <path d="M52 169 Q110 176 168 169" fill="none" stroke="#E2E8E5" strokeWidth="3" strokeLinecap="round" />
        <path
          d="M52 169 Q110 176 168 169"
          fill="none"
          stroke="#0F6A63"
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray="118"
          strokeDashoffset={118 - (118 * clampedPct) / 100}
        />
      </svg>

      <div className="mt-2 text-center">
        <p className="font-display text-sm font-semibold text-[#142321]">{rankName}</p>
        <p className="text-xs text-[#526561] tabular-nums mt-0.5">
          Stage {safeStage + 1} of 5 · {clampedPct}% to next bloom
        </p>
      </div>
    </div>
  );
}
