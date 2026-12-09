import React from 'react';

interface ToggleOption<T extends string | number | boolean> {
  value: T;
  label: string;
}

interface ToggleSwitchProps<T extends string | number | boolean> {
  label: string;
  value: T;
  options: ToggleOption<T>[];
  onChange: (next: T) => void;
}

/**
 * Tactile 2-way or 3-way hardware metal bat-handle toggle switch.
 */
export function ToggleSwitch<T extends string | number | boolean>({
  label,
  value,
  options,
  onChange,
}: ToggleSwitchProps<T>) {
  const currentIndex = Math.max(
    0,
    options.findIndex((o) => o.value === value)
  );

  const cycleNext = () => {
    const nextIdx = (currentIndex + 1) % options.length;
    onChange(options[nextIdx].value);
  };

  // Angle/offset for the miniature chrome bat handle
  const batOffsetY =
    options.length === 2
      ? currentIndex === 0
        ? -6
        : 6
      : currentIndex === 0
      ? -7
      : currentIndex === 1
      ? 0
      : 7;

  return (
    <div className="flex flex-col items-center select-none">
      <span className="text-[10px] font-semibold tracking-[0.11em] text-[#1A2938] mb-1.5 whitespace-nowrap">
        {label}
      </span>

      <div className="flex items-center gap-2.5">
        {/* Metal toggle bushing + bat handle */}
        <button
          type="button"
          onClick={cycleNext}
          aria-label={`${label}: ${options[currentIndex]?.label ?? ''}. Click to switch.`}
          className="relative w-8 h-10 flex items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4C7394] cursor-pointer"
        >
          {/* Hex nut & threaded collar */}
          <span
            aria-hidden="true"
            className="w-6 h-6 rounded-full border border-[#7A8C9E] bg-gradient-to-b from-[#EDF2F6] via-[#C6D2DC] to-[#8C9CAB] shadow-[inset_0_1px_1px_rgba(255,255,255,0.9),0_2px_4px_rgba(20,34,48,0.28)] flex items-center justify-center"
          >
            <span className="w-3.5 h-3.5 rounded-full bg-[#1C2C3B] shadow-inner" />
          </span>

          {/* Chrome bat handle */}
          <span
            aria-hidden="true"
            className="toggle-bat absolute w-[9px] h-[15px] rounded-full border border-[#6E7F8F]/70 transition-transform duration-150 ease-[cubic-bezier(0.16,1,0.3,1)]"
            style={{
              transform: `translateY(${batOffsetY}px)`,
            }}
          />
        </button>

        {/* Direct clickable position legend */}
        <div className="flex flex-col gap-0.5 text-left">
          {options.map((opt, idx) => {
            const active = idx === currentIndex;
            return (
              <button
                key={String(opt.value)}
                type="button"
                onClick={() => onChange(opt.value)}
                className={`text-[10px] font-mono leading-tight text-left px-1 py-0.5 rounded transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'text-[#162433] font-semibold bg-[#C4D7E6]/55'
                    : 'text-[#5A6E82] hover:text-[#1A2938]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
