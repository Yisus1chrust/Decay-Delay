import React from 'react';

interface FootswitchProps {
  label: string;
  stateText: string;
  active: boolean;
  ledTone?: 'amber' | 'sky';
  onToggle: () => void;
}

/**
 * Heavy knurled metallic stompbox footswitch with translucent jewel LED lens
 * and explicit accessible state label (never hue-only).
 */
export const Footswitch: React.FC<FootswitchProps> = ({
  label,
  stateText,
  active,
  ledTone = 'amber',
  onToggle,
}) => {
  const ledGlow =
    ledTone === 'amber'
      ? active
        ? 'bg-[#F0B45A] border-[#B67827] shadow-[0_0_12px_3px_rgba(240,180,90,0.68),inset_0_1px_2px_rgba(255,255,255,0.9)]'
        : 'bg-[#7A8794]/50 border-[#586776]/60 shadow-inner'
      : active
      ? 'bg-[#6DB4E8] border-[#2E6C9B] shadow-[0_0_12px_3px_rgba(109,180,232,0.72),inset_0_1px_2px_rgba(255,255,255,0.9)]'
      : 'bg-[#7A8794]/50 border-[#586776]/60 shadow-inner';

  return (
    <div className="flex flex-col items-center gap-1.5 select-none">
      {/* Jewel bezel LED + explicit status text */}
      <div className="flex items-center gap-1.5">
        <span
          aria-hidden="true"
          className="w-3.5 h-3.5 rounded-full bg-gradient-to-b from-[#DCE4EB] to-[#8C9BA8] p-[2px] shadow-sm flex items-center justify-center"
        >
          <span className={`w-full h-full rounded-full border transition-all duration-150 ${ledGlow}`} />
        </span>
        <span className="font-mono text-[10px] tracking-[0.06em] text-[#223547] font-medium whitespace-nowrap">
          {stateText}
        </span>
      </div>

      {/* Stomp button assembly */}
      <button
        type="button"
        onClick={onToggle}
        aria-pressed={active}
        aria-label={`${label} (${stateText})`}
        className="group relative w-[58px] h-[58px] rounded-full flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A2938] focus-visible:ring-offset-2 focus-visible:ring-offset-[#B8CFE0]"
      >
        {/* Outer nylon & chrome mounting washer */}
        <span
          aria-hidden="true"
          className="absolute inset-0 rounded-full bg-gradient-to-b from-[#F4EFE6] to-[#C8BFB0] border border-[#6E8091]/45 shadow-[0_3px_6px_rgba(20,34,48,0.22)]"
        />
        {/* Hex nut ring */}
        <span
          aria-hidden="true"
          className="absolute inset-[6px] rounded-full bg-gradient-to-b from-[#DCE3EA] via-[#A9B7C4] to-[#7D8D9C] border border-[#5C6D7D]/55"
        />
        {/* Recessed plunger cap */}
        <span
          aria-hidden="true"
          className="footswitch-cap relative w-[34px] h-[34px] rounded-full border border-[#667788]/60 transition-transform duration-100 flex items-center justify-center"
        >
          <span className="w-[20px] h-[20px] rounded-full border border-white/55 bg-gradient-to-b from-white/30 to-transparent" />
        </span>
      </button>

      <span className="text-[10.5px] font-semibold tracking-[0.14em] text-[#1A2938] whitespace-nowrap">
        {label}
      </span>
    </div>
  );
};
