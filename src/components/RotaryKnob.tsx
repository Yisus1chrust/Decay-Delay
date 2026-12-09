import React, { useCallback, useRef } from 'react';

interface RotaryKnobProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  defaultValue: number;
  displayValue: string;
  unit?: string;
  size?: 'sm' | 'md' | 'lg';
  variant?: 'cream' | 'slate';
  skew?: number; // < 1 gives finer resolution at lower values (Hz, ms)
  accentArc?: boolean;
  onChange: (nextValue: number) => void;
  onGestureStart?: () => void;
  onGestureEnd?: () => void;
}

const MIN_ANGLE = -135;
const MAX_ANGLE = 135;

export const RotaryKnob: React.FC<RotaryKnobProps> = ({
  label,
  value,
  min,
  max,
  step = 0.1,
  defaultValue,
  displayValue,
  unit,
  size = 'md',
  variant = 'cream',
  skew = 1,
  accentArc = false,
  onChange,
  onGestureStart,
  onGestureEnd,
}) => {
  const dragStateRef = useRef<{ startY: number; startNorm: number; active: boolean }>({
    startY: 0,
    startNorm: 0,
    active: false,
  });

  const valueToNorm = useCallback(
    (v: number): number => {
      const clamped = Math.max(min, Math.min(max, v));
      const linear = (clamped - min) / (max - min || 1);
      return skew !== 1 ? Math.pow(linear, skew) : linear;
    },
    [min, max, skew]
  );

  const normToValue = useCallback(
    (n: number): number => {
      const clamped = Math.max(0, Math.min(1, n));
      const linear = skew !== 1 ? Math.pow(clamped, 1 / skew) : clamped;
      const raw = min + linear * (max - min);
      const snapped = step > 0 ? Math.round(raw / step) * step : raw;
      return Math.max(min, Math.min(max, Number(snapped.toFixed(3))));
    },
    [min, max, skew, step]
  );

  const norm = valueToNorm(value);
  const angle = MIN_ANGLE + norm * (MAX_ANGLE - MIN_ANGLE);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      startY: e.clientY,
      startNorm: valueToNorm(value),
      active: true,
    };
    onGestureStart?.();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current.active) return;
    const sensitivity = e.shiftKey ? 460 : 155;
    const deltaNorm = (dragStateRef.current.startY - e.clientY) / sensitivity;
    const nextVal = normToValue(dragStateRef.current.startNorm + deltaNorm);
    if (nextVal !== value) {
      onChange(nextVal);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current.active) return;
    dragStateRef.current.active = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer already released
    }
    onGestureEnd?.();
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.025 : -0.025;
    const nextVal = normToValue(valueToNorm(value) + (e.shiftKey ? delta * 0.25 : delta));
    onGestureStart?.();
    onChange(nextVal);
    onGestureEnd?.();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    let delta = 0;
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') delta = e.shiftKey ? 0.01 : 0.04;
    if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') delta = e.shiftKey ? -0.01 : -0.04;
    if (e.key === 'Home') {
      e.preventDefault();
      onGestureStart?.();
      onChange(min);
      onGestureEnd?.();
      return;
    }
    if (e.key === 'End') {
      e.preventDefault();
      onGestureStart?.();
      onChange(max);
      onGestureEnd?.();
      return;
    }
    if (delta !== 0) {
      e.preventDefault();
      onGestureStart?.();
      onChange(normToValue(valueToNorm(value) + delta));
      onGestureEnd?.();
    }
  };

  const handleDoubleClick = () => {
    onGestureStart?.();
    onChange(defaultValue);
    onGestureEnd?.();
  };

  const dims =
    size === 'lg'
      ? { svg: 88, cap: 58, tickR1: 37, tickR2: 41.5, arcR: 35 }
      : size === 'sm'
      ? { svg: 58, cap: 38, tickR1: 23, tickR2: 26.5, arcR: 22 }
      : { svg: 76, cap: 50, tickR1: 31, tickR2: 35.5, arcR: 29.5 };

  const center = dims.svg / 2;
  const ticks = 11;

  // Arc stroke path helper
  const describeArc = (radius: number, startDeg: number, endDeg: number) => {
    const toRad = (deg: number) => ((deg - 90) * Math.PI) / 180;
    const startX = center + radius * Math.cos(toRad(startDeg));
    const startY = center + radius * Math.sin(toRad(startDeg));
    const endX = center + radius * Math.cos(toRad(endDeg));
    const endY = center + radius * Math.sin(toRad(endDeg));
    const largeArc = endDeg - startDeg > 180 ? 1 : 0;
    return `M ${startX} ${startY} A ${radius} ${radius} 0 ${largeArc} 1 ${endX} ${endY}`;
  };

  return (
    <div className="flex flex-col items-center select-none">
      <div
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-valuetext={unit ? `${displayValue} ${unit}` : displayValue}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
        onKeyDown={handleKeyDown}
        onDoubleClick={handleDoubleClick}
        title={`${label}: ${displayValue}${unit ? ` ${unit}` : ''} (Drag, Scroll, or Double-click to reset)`}
        className="relative flex items-center justify-center rounded-full cursor-ns-resize touch-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4C7394] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F4EFE6]"
        style={{ width: dims.svg, height: dims.svg }}
      >
        {/* Calibrated radial scale ticks & progress arc */}
        <svg
          width={dims.svg}
          height={dims.svg}
          viewBox={`0 0 ${dims.svg} ${dims.svg}`}
          className="pointer-events-none"
          aria-hidden="true"
        >
          {/* Base quiet track */}
          <path
            d={describeArc(dims.arcR, MIN_ANGLE, MAX_ANGLE)}
            fill="none"
            stroke="rgba(26, 41, 56, 0.14)"
            strokeWidth="2"
            strokeLinecap="round"
          />

          {/* Active calibrated value arc */}
          {norm > 0.005 && (
            <path
              d={describeArc(dims.arcR, MIN_ANGLE, angle)}
              fill="none"
              stroke={accentArc ? '#8C6A3E' : '#4A7396'}
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          )}

          {/* Dial ticks */}
          {Array.from({ length: ticks }).map((_, idx) => {
            const tNorm = idx / (ticks - 1);
            const deg = MIN_ANGLE + tNorm * (MAX_ANGLE - MIN_ANGLE);
            const rad = ((deg - 90) * Math.PI) / 180;
            const isMajor = idx === 0 || idx === 5 || idx === ticks - 1;
            const x1 = center + dims.tickR1 * Math.cos(rad);
            const y1 = center + dims.tickR1 * Math.sin(rad);
            const x2 = center + (isMajor ? dims.tickR2 + 1 : dims.tickR2) * Math.cos(rad);
            const y2 = center + (isMajor ? dims.tickR2 + 1 : dims.tickR2) * Math.sin(rad);
            return (
              <line
                key={idx}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={isMajor ? 'rgba(26, 41, 56, 0.58)' : 'rgba(26, 41, 56, 0.28)'}
                strokeWidth={isMajor ? 1.3 : 1}
                strokeLinecap="round"
              />
            );
          })}
        </svg>

        {/* Tactile machined rotary knob cap */}
        <div
          className={`absolute rounded-full border transition-transform duration-75 ease-out ${
            variant === 'slate'
              ? 'knob-body-blue border-[#162331]/80'
              : 'knob-body border-[#B4A791]/75'
          }`}
          style={{
            width: dims.cap,
            height: dims.cap,
            transform: `rotate(${angle}deg)`,
          }}
        >
          {/* Subtle inner bevel ring */}
          <div
            className={`absolute inset-[4px] rounded-full border ${
              variant === 'slate'
                ? 'border-[#89AECB]/20'
                : 'border-white/70'
            }`}
          />
          {/* Indicator pointer line */}
          <div
            className={`absolute left-1/2 -translate-x-1/2 top-[4px] rounded-full ${
              variant === 'slate'
                ? 'w-[2.5px] h-[13px] bg-[#F4EFE6]'
                : 'w-[2.5px] h-[12px] bg-[#1A2938]'
            }`}
          />
        </div>
      </div>

      {/* Hardware silkscreen label & live calibrated readout */}
      <span
        className={`mt-1 font-semibold tracking-[0.11em] text-[#1A2938] leading-tight whitespace-nowrap ${
          size === 'sm' ? 'text-[10px]' : 'text-[11px]'
        }`}
      >
        {label}
      </span>
      <span className="mt-0.5 font-mono tabular-nums text-[10.5px] text-[#44596E] leading-none whitespace-nowrap">
        {displayValue}
        {unit ? <span className="ml-0.5 text-[9.5px] text-[#647A8F]">{unit}</span> : null}
      </span>
    </div>
  );
};
