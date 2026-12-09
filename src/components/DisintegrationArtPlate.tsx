import React, { useEffect, useRef, useState } from 'react';
import type { MeterTelemetry } from '../types/plugin';

interface DisintegrationArtPlateProps {
  wear: number;      // 0 - 100
  feedback: number;  // 0 - 110
  freeze: boolean;
  bypassed: boolean;
  telemetry: MeterTelemetry;
}

const BASINSKI_ART_URL = '/assets/aistudio/Screenshot_2026-12-09_at_2.41.11_p.m._e759f48e.jpg';

/**
 * Center archival artwork plate inspired by William Basinski's "The Disintegration Loops".
 * Frames the provided atmospheric photograph cleanly in a cream/light-blue studio matte
 * border and renders a delicate, live reactive tape-erosion waveform along the lower horizon.
 */
export const DisintegrationArtPlate: React.FC<DisintegrationArtPlateProps> = ({
  wear,
  feedback,
  freeze,
  bypassed,
  telemetry,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [imgError, setImgError] = useState(false);

  // Subtle fading tape-loop trace reflecting real-time wet audio & magnetic oxide wear
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const wearNorm = wear / 100;
    const fbNorm = Math.min(1, feedback / 100);
    const activeEnergy = bypassed ? 0.04 : Math.max(0.08, telemetry.wetLevel * 0.9 + telemetry.inputLevel * 0.35);
    const phase = telemetry.loopPhase * Math.PI * 2;

    // Quiet baseline horizon rule
    ctx.strokeStyle = 'rgba(244, 239, 230, 0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.52);
    ctx.lineTo(w, h * 0.52);
    ctx.stroke();

    // Primary fading magnetic tape contour
    ctx.beginPath();
    const steps = 88;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = t * w;
      // Progressive decay envelope from left (write head) to right (disintegrating tail)
      const decayEnv = freeze
        ? 0.72 + 0.2 * Math.cos(t * Math.PI)
        : Math.pow(1 - t * (0.85 - fbNorm * 0.55), 1.35);

      const carrier =
        Math.sin(t * 14 + phase * 2) * 0.6 +
        Math.sin(t * 29 - phase * 1.4) * 0.25 +
        Math.cos(t * 7 + phase) * 0.15;

      // Subtle oxide fragmentation jitter proportional to Wear
      const grain =
        wearNorm > 0.05
          ? Math.sin(t * 97 + phase * 5.2) * wearNorm * 0.42 * (0.4 + telemetry.erosionLevel)
          : 0;

      const amp = (h * 0.36) * activeEnergy * decayEnv;
      const y = h * 0.52 + (carrier + grain) * amp;

      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }

    const grad = ctx.createLinearGradient(0, 0, w, 0);
    if (freeze) {
      grad.addColorStop(0, 'rgba(180, 217, 242, 0.92)');
      grad.addColorStop(0.5, 'rgba(244, 239, 230, 0.85)');
      grad.addColorStop(1, 'rgba(180, 217, 242, 0.45)');
    } else {
      grad.addColorStop(0, 'rgba(244, 239, 230, 0.86)');
      grad.addColorStop(0.6, 'rgba(196, 215, 230, 0.52)');
      grad.addColorStop(1, 'rgba(196, 215, 230, 0.08)');
    }

    ctx.strokeStyle = grad;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Subtle moving loop-head position hairline
    const headX = telemetry.loopPhase * w;
    ctx.strokeStyle = freeze
      ? 'rgba(158, 210, 246, 0.65)'
      : 'rgba(244, 239, 230, 0.38)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(headX, h * 0.15);
    ctx.lineTo(headX, h * 0.88);
    ctx.stroke();
  }, [wear, feedback, freeze, bypassed, telemetry]);

  // Subtle atmospheric fade responds gently to tape wear without obscuring legibility
  const imgFilter = `saturate(${(0.84 - (wear / 100) * 0.24).toFixed(2)}) contrast(${(
    1.02 - (wear / 100) * 0.08
  ).toFixed(2)})`;

  return (
    <div className="relative flex flex-col items-center">
      {/* Cream passe-partout archival bezel inset cleanly in the pedal face */}
      <div className="w-full rounded-[10px] p-[7px] bg-[#EFE8DC] border border-[#C6B9A3]/80 shadow-[inset_0_1px_3px_rgba(26,41,56,0.16),0_1px_0_rgba(255,255,255,0.85)]">
        <div className="relative w-full h-[142px] rounded-[5px] overflow-hidden bg-[#263547] border border-[#1E2E3F]/30">
          {!imgError ? (
            <img
              src={BASINSKI_ART_URL}
              alt="Atmospheric fading twilight horizon inspired by The Disintegration Loops"
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover object-center transition-[filter,opacity] duration-300"
              style={{
                filter: imgFilter,
                opacity: bypassed ? 0.58 : 0.92,
              }}
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-b from-[#96AFC4] via-[#D8C5C1] to-[#232A34]" />
          )}

          {/* Soft light-blue & cream atmospheric wash + bottom legibility scrim */}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-b from-[#B9D1E4]/20 via-transparent to-[#15212E]/82 pointer-events-none"
          />
          <div
            aria-hidden="true"
            className="tape-grain-overlay absolute inset-0 pointer-events-none transition-opacity duration-300"
            style={{ opacity: 0.18 + (wear / 100) * 0.48 }}
          />

          {/* Quiet pedal title lockup at top-left of art plate */}
          <div className="absolute inset-x-3 top-2.5 flex items-baseline justify-between pointer-events-none">
            <h1 className="font-serif italic text-[22px] leading-none text-[#F7F3EC] drop-shadow-[0_1px_4px_rgba(16,26,38,0.65)] tracking-wide">
              Decay Delay
            </h1>
            <span className="font-mono text-[9.5px] tracking-[0.14em] text-[#E6EEF5]/90 drop-shadow-[0_1px_2px_rgba(16,26,38,0.65)]">
              {freeze ? 'LOOP FROZEN' : bypassed ? 'BYPASSED' : 'TAPE LOOP'}
            </span>
          </div>

          {/* Live fading tape-loop trace along the bottom horizon */}
          <div className="absolute inset-x-2.5 bottom-1.5 pointer-events-none">
            <canvas
              ref={canvasRef}
              width={320}
              height={34}
              className="w-full h-[30px] block"
              aria-hidden="true"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
