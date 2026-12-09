import React, { useState } from 'react';

export const DEFAULT_MST_LOGO_SRC =
  '/assets/aistudio/MODULAR_SOUND_TECHNOLOGIES_V3.3_FONT_TBG_a208dbed.png';

interface ModularSoundLogoProps {
  /** Surface variant ensures crisp contrast on light/cream or dark/contrast hardware plates */
  surface?: 'light' | 'dark';
  /** Optional override path to a custom PNG/SVG logo graphic */
  logoSrc?: string;
  compact?: boolean;
  className?: string;
}

/**
 * Dedicated branding component for MODULAR SOUND TECHNOLOGIES.
 * Renders the provided MODULAR SOUND TECHNOLOGIES transparent emblem & wordmark
 * cleanly on light/cream or dark/contrast surfaces, with a crisp SVG fallback.
 */
export const ModularSoundLogo: React.FC<ModularSoundLogoProps> = ({
  surface = 'light',
  logoSrc = DEFAULT_MST_LOGO_SRC,
  compact = false,
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const isDark = surface === 'dark';

  const inkClass = isDark ? 'text-[#F4EFE6]' : 'text-[#1A2938]';
  const mutedClass = isDark ? 'text-[#B9CFE0]' : 'text-[#44596E]';
  const strokeHex = isDark ? '#F4EFE6' : '#1A2938';
  const accentHex = isDark ? '#9EC2DD' : '#4C7394';

  if (logoSrc && !imgFailed) {
    return (
      <div
        className={`inline-flex items-center justify-center select-none ${className}`}
        aria-label="Modular Sound Technologies"
      >
        <img
          src={logoSrc}
          alt="Modular Sound Technologies"
          referrerPolicy="no-referrer"
          draggable={false}
          onError={() => setImgFailed(true)}
          className={`${compact ? 'h-12' : 'h-[72px]'} w-auto object-contain block ${
            isDark ? 'brightness-0 invert opacity-95' : 'opacity-92 contrast-110'
          }`}
        />
      </div>
    );
  }

  return (
    <div
      className={`inline-flex items-center gap-2.5 select-none ${className}`}
      aria-label="Modular Sound Technologies"
    >
      <svg
        width={compact ? 24 : 30}
        height={compact ? 24 : 30}
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect x="2" y="2" width="28" height="28" rx="4" stroke={strokeHex} strokeWidth="1.4" />
        <circle cx="10.5" cy="11.5" r="3" stroke={strokeHex} strokeWidth="1.35" />
        <circle cx="21.5" cy="11.5" r="3" stroke={strokeHex} strokeWidth="1.35" />
        <path
          d="M10.5 14.5C10.5 20.5 21.5 20.5 21.5 14.5"
          stroke={accentHex}
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        <line x1="7" y1="23.5" x2="25" y2="23.5" stroke={strokeHex} strokeWidth="1.2" strokeLinecap="round" />
      </svg>

      <div className="flex flex-col leading-none">
        <span className={`font-semibold tracking-[0.18em] text-[10.5px] ${inkClass}`}>
          MODULAR SOUND
        </span>
        <span className={`mt-0.5 font-mono tracking-[0.24em] text-[8px] ${mutedClass}`}>
          TECHNOLOGIES
        </span>
      </div>
    </div>
  );
};
