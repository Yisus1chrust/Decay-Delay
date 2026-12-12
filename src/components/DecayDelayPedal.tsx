import React, { useEffect, useRef, useState } from 'react';
import {
  computeEffectiveDelayMs,
  DEFAULT_PARAMS,
  STEREO_MODES,
  SYNC_DIVISIONS,
  type DecayDelayParams,
  type MeterTelemetry,
  type PresetActionResult,
  type StereoModeIndex,
  type UserPresetRecord,
} from '../types/plugin';
import { RotaryKnob } from './RotaryKnob';
import { ToggleSwitch } from './ToggleSwitch';
import { Footswitch } from './Footswitch';
import { DisintegrationArtPlate } from './DisintegrationArtPlate';
import { ModularSoundLogo } from './ModularSoundLogo';
import { PresetBar } from './PresetBar';

interface DecayDelayPedalProps {
  params: DecayDelayParams;
  presetName: string;
  isPresetDirty: boolean;
  userPresets: UserPresetRecord[];
  hostBpm: number;
  telemetry: MeterTelemetry;
  logoSrc?: string;
  logoSurface?: 'light' | 'dark';
  onParamChange: <K extends keyof DecayDelayParams>(key: K, value: DecayDelayParams[K]) => void;
  onGestureStart: (key: keyof DecayDelayParams) => void;
  onGestureEnd: (key: keyof DecayDelayParams) => void;
  onBpmChange: (bpm: number) => void;
  onRefreshUserPresets: () => Promise<void>;
  onSelectFactoryPreset: (presetIndex: number) => void;
  onSelectUserPreset: (name: string) => Promise<PresetActionResult>;
  onSaveUserPreset: (name: string) => Promise<PresetActionResult>;
  onDeleteUserPreset: (name: string) => Promise<PresetActionResult>;
}

function formatFrequency(hz: number): { value: string; unit: string } {
  if (hz >= 1000) {
    return { value: (hz / 1000).toFixed(1), unit: 'kHz' };
  }
  return { value: Math.round(hz).toString(), unit: 'Hz' };
}

export const DecayDelayPedal: React.FC<DecayDelayPedalProps> = ({
  params,
  presetName,
  isPresetDirty,
  userPresets,
  hostBpm,
  telemetry,
  logoSrc,
  logoSurface = 'light',
  onParamChange,
  onGestureStart,
  onGestureEnd,
  onBpmChange,
  onRefreshUserPresets,
  onSelectFactoryPreset,
  onSelectUserPreset,
  onSaveUserPreset,
  onDeleteUserPreset,
}) => {
  const [editingBpm, setEditingBpm] = useState(false);
  const [bpmDraft, setBpmDraft] = useState('');
  const bpmInputRef = useRef<HTMLInputElement | null>(null);
  const lastBpmTapRef = useRef<number>(0);

  const effectiveMs = Math.round(computeEffectiveDelayMs(params, hostBpm));
  const toneFmt = formatFrequency(params.tone);
  const hpFmt = formatFrequency(params.highPass);
  const currentSyncDiv = SYNC_DIVISIONS[params.syncDivision] ?? SYNC_DIVISIONS[3];

  const formattedBpm = Number.isInteger(Number(hostBpm.toFixed(1)))
    ? Math.round(hostBpm).toString()
    : hostBpm.toFixed(1);

  useEffect(() => {
    if (editingBpm) {
      bpmInputRef.current?.focus();
      bpmInputRef.current?.select();
    }
  }, [editingBpm]);

  const startEditingBpm = () => {
    setBpmDraft(formattedBpm);
    setEditingBpm(true);
  };

  const commitBpmDraft = () => {
    const trimmed = bpmDraft.trim();
    if (trimmed === '') {
      // Clearing input reverts to DAW host tempo (0 clears manual override in C++)
      onBpmChange(0);
      setEditingBpm(false);
      return;
    }
    const parsed = Number(trimmed);
    if (!Number.isNaN(parsed) && Number.isFinite(parsed)) {
      const clamped = Math.max(30, Math.min(300, Math.round(parsed * 10) / 10));
      onBpmChange(clamped);
    }
    setEditingBpm(false);
  };

  const handleBpmTouchEnd = (e: React.TouchEvent<HTMLButtonElement>) => {
    const now = Date.now();
    if (now - lastBpmTapRef.current < 340) {
      e.preventDefault();
      lastBpmTapRef.current = 0;
      startEditingBpm();
    } else {
      lastBpmTapRef.current = now;
    }
  };

  return (
    <div className="relative w-full max-w-[850px] mx-auto select-none">
      {/* Subtle Top Hardware 1/4" Jack Sleeves & 9V DC Port */}
      <div
        aria-hidden="true"
        className="flex items-end justify-between px-16 -mb-[2px] pointer-events-none"
      >
        <div className="flex items-end gap-5">
          <div className="flex flex-col items-center">
            <div className="w-7 h-2 rounded-t-[3px] bg-gradient-to-r from-[#8D9BA8] via-[#DCE4EC] to-[#8795A2] border border-b-0 border-[#5E6E7E]/50" />
            <div className="w-9 h-1.5 bg-gradient-to-r from-[#788896] via-[#C3D0DC] to-[#748492] border-x border-[#5E6E7E]/50" />
          </div>
          <div className="flex flex-col items-center">
            <div className="w-7 h-2 rounded-t-[3px] bg-gradient-to-r from-[#8D9BA8] via-[#DCE4EC] to-[#8795A2] border border-b-0 border-[#5E6E7E]/50" />
            <div className="w-9 h-1.5 bg-gradient-to-r from-[#788896] via-[#C3D0DC] to-[#748492] border-x border-[#5E6E7E]/50" />
          </div>
        </div>

        {/* 9V DC Center Jack */}
        <div className="w-6 h-2.5 rounded-t-[2px] bg-[#223140] border border-b-0 border-[#131E29]" />

        <div className="flex items-end gap-5">
          <div className="flex flex-col items-center">
            <div className="w-7 h-2 rounded-t-[3px] bg-gradient-to-r from-[#8D9BA8] via-[#DCE4EC] to-[#8795A2] border border-b-0 border-[#5E6E7E]/50" />
            <div className="w-9 h-1.5 bg-gradient-to-r from-[#788896] via-[#C3D0DC] to-[#748492] border-x border-[#5E6E7E]/50" />
          </div>
          <div className="flex flex-col items-center">
            <div className="w-7 h-2 rounded-t-[3px] bg-gradient-to-r from-[#8D9BA8] via-[#DCE4EC] to-[#8795A2] border border-b-0 border-[#5E6E7E]/50" />
            <div className="w-9 h-1.5 bg-gradient-to-r from-[#788896] via-[#C3D0DC] to-[#748492] border-x border-[#5E6E7E]/50" />
          </div>
        </div>
      </div>

      {/* Main Powder-Coated Light-Blue Stompbox Chassis */}
      <div className="pedal-enclosure-surface relative rounded-[24px] p-4 sm:p-5 border border-[#7E9EB8]/70">
        {/* 4 Recessed Corner Chassis Screws */}
        {[
          'top-3 left-3 rotate-[24deg]',
          'top-3 right-3 -rotate-[18deg]',
          'bottom-3 left-3 rotate-[68deg]',
          'bottom-3 right-3 -rotate-[42deg]',
        ].map((pos, i) => (
          <div
            key={i}
            aria-hidden="true"
            className={`pedal-screw absolute ${pos} w-3.5 h-3.5 rounded-full border border-[#5D7082]/60 flex items-center justify-center pointer-events-none`}
          >
            <span className="w-2.5 h-[1.2px] bg-[#465768]/75 rounded-full" />
          </div>
        ))}

        {/* Subtle Top Edge I/O Silkscreen Legend */}
        <div className="flex items-center justify-between px-10 pb-2 text-[9px] font-mono tracking-[0.16em] text-[#2F4559]/85">
          <span>IN L (MONO) · IN R</span>
          <span className="font-semibold tracking-[0.22em] text-[#1A2938]">MODULAR SOUND TECHNOLOGIES</span>
          <span>OUT L · OUT R</span>
        </div>

        {/* Inner Architectural Cream Faceplate */}
        <div className="pedal-cream-plate rounded-[14px] border border-[#C6BBA7]/80 px-4 sm:px-6 pt-5 pb-4">
          {/* Top Bank: 5 Primary Tactile Rotary Knobs */}
          <div className="grid grid-cols-5 gap-2 sm:gap-4 items-center justify-items-center">
            {/* 1. Delay Time / Sync Division */}
            {params.syncEnabled ? (
              <RotaryKnob
                label="TIME"
                value={params.syncDivision}
                min={0}
                max={SYNC_DIVISIONS.length - 1}
                step={1}
                defaultValue={DEFAULT_PARAMS.syncDivision}
                displayValue={currentSyncDiv.label}
                onChange={(v) => onParamChange('syncDivision', Math.round(v))}
                onGestureStart={() => onGestureStart('syncDivision')}
                onGestureEnd={() => onGestureEnd('syncDivision')}
              />
            ) : (
              <RotaryKnob
                label="TIME"
                value={params.delayTime}
                min={20}
                max={2000}
                step={1}
                skew={0.45}
                defaultValue={DEFAULT_PARAMS.delayTime}
                displayValue={Math.round(params.delayTime).toString()}
                unit="ms"
                onChange={(v) => onParamChange('delayTime', v)}
                onGestureStart={() => onGestureStart('delayTime')}
                onGestureEnd={() => onGestureEnd('delayTime')}
              />
            )}

            {/* 2. Feedback */}
            <RotaryKnob
              label="FEEDBACK"
              value={params.feedback}
              min={0}
              max={99}
              step={0.5}
              defaultValue={DEFAULT_PARAMS.feedback}
              displayValue={Math.round(params.feedback).toString()}
              unit="%"
              accentArc={params.feedback > 95}
              onChange={(v) => onParamChange('feedback', v)}
              onGestureStart={() => onGestureStart('feedback')}
              onGestureEnd={() => onGestureEnd('feedback')}
            />

            {/* 3. Hero Focal Knob: Tape Wear / Disintegration */}
            <RotaryKnob
              label="WEAR"
              value={params.wear}
              min={0}
              max={100}
              step={0.5}
              size="lg"
              variant="slate"
              defaultValue={DEFAULT_PARAMS.wear}
              displayValue={Math.round(params.wear).toString()}
              unit="%"
              accentArc
              onChange={(v) => onParamChange('wear', v)}
              onGestureStart={() => onGestureStart('wear')}
              onGestureEnd={() => onGestureEnd('wear')}
            />

            {/* 4. Tone Low-Pass */}
            <RotaryKnob
              label="TONE"
              value={params.tone}
              min={600}
              max={16000}
              step={10}
              skew={0.35}
              defaultValue={DEFAULT_PARAMS.tone}
              displayValue={toneFmt.value}
              unit={toneFmt.unit}
              onChange={(v) => onParamChange('tone', v)}
              onGestureStart={() => onGestureStart('tone')}
              onGestureEnd={() => onGestureEnd('tone')}
            />

            {/* 5. Dry / Wet Mix */}
            <RotaryKnob
              label="MIX"
              value={params.mix}
              min={0}
              max={100}
              step={0.5}
              defaultValue={DEFAULT_PARAMS.mix}
              displayValue={Math.round(params.mix).toString()}
              unit="%"
              onChange={(v) => onParamChange('mix', v)}
              onGestureStart={() => onGestureStart('mix')}
              onGestureEnd={() => onGestureEnd('mix')}
            />
          </div>

          {/* Tape Transport Character: wow/flutter + saturation */}
          <div className="mt-3 grid grid-cols-3 gap-2 sm:gap-4 items-center justify-items-center">
            <RotaryKnob
              label="WOW RATE"
              value={params.wowRate}
              min={0.1}
              max={1}
              step={0.01}
              size="sm"
              defaultValue={DEFAULT_PARAMS.wowRate}
              displayValue={params.wowRate.toFixed(2)}
              unit="Hz"
              onChange={(v) => onParamChange('wowRate', v)}
              onGestureStart={() => onGestureStart('wowRate')}
              onGestureEnd={() => onGestureEnd('wowRate')}
            />
            <RotaryKnob
              label="WOW DEPTH"
              value={params.wowDepth}
              min={0.5}
              max={2}
              step={0.01}
              size="sm"
              defaultValue={DEFAULT_PARAMS.wowDepth}
              displayValue={params.wowDepth.toFixed(2)}
              unit="ms"
              onChange={(v) => onParamChange('wowDepth', v)}
              onGestureStart={() => onGestureStart('wowDepth')}
              onGestureEnd={() => onGestureEnd('wowDepth')}
            />
            <RotaryKnob
              label="TAPE SAT"
              value={params.tapeSat}
              min={0}
              max={100}
              step={0.5}
              size="sm"
              defaultValue={DEFAULT_PARAMS.tapeSat}
              displayValue={Math.round(params.tapeSat).toString()}
              unit="%"
              onChange={(v) => onParamChange('tapeSat', v)}
              onGestureStart={() => onGestureStart('tapeSat')}
              onGestureEnd={() => onGestureEnd('tapeSat')}
            />
          </div>

          {/* Crisp Hairline Silkscreen Divider */}
          <div className="my-4 border-t border-[#1A2938]/12" />

          {/* Middle Bay: Switches | Disintegration Loops Art Plate | Filter & Presets */}
          <div className="grid grid-cols-1 md:grid-cols-[155px_1fr_155px] gap-4 items-center">
            {/* Left Toggle Column */}
            <div className="flex flex-row md:flex-col items-center md:items-start justify-around md:justify-center gap-4">
              <ToggleSwitch<boolean>
                label="CLOCK"
                value={params.syncEnabled}
                options={[
                  { value: false, label: 'Free' },
                  { value: true, label: 'Sync' },
                ]}
                onChange={(next) => {
                  onGestureStart('syncEnabled');
                  onParamChange('syncEnabled', next);
                  onGestureEnd('syncEnabled');
                }}
              />

              <ToggleSwitch<StereoModeIndex>
                label="ROUTING"
                value={params.stereoMode}
                options={STEREO_MODES.map((m) => ({ value: m.index, label: m.label }))}
                onChange={(next) => {
                  onGestureStart('stereoMode');
                  onParamChange('stereoMode', next);
                  onGestureEnd('stereoMode');
                }}
              />
            </div>

            {/* Center Focal Anchor: The Disintegration Loops Artwork Plate */}
            <div className="w-full">
              <DisintegrationArtPlate
                wear={params.wear}
                feedback={params.feedback}
                freeze={params.freeze}
                bypassed={params.bypass}
                telemetry={telemetry}
              />
              {/* Calibrated delay readout (double-tap BPM to edit) & compact native Preset Bar */}
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 px-0.5">
                <div className="inline-flex items-center gap-1 font-mono tabular-nums text-[10px] text-[#4C6276] whitespace-nowrap">
                  <span>{effectiveMs} ms</span>
                  <span aria-hidden="true">·</span>
                  {editingBpm ? (
                    <span className="inline-flex items-center gap-1">
                      <input
                        ref={bpmInputRef}
                        type="number"
                        inputMode="decimal"
                        min={30}
                        max={300}
                        step={0.5}
                        value={bpmDraft}
                        aria-label="Custom song BPM"
                        onChange={(e) => setBpmDraft(e.target.value)}
                        onBlur={commitBpmDraft}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            commitBpmDraft();
                          } else if (e.key === 'Escape') {
                            e.preventDefault();
                            setEditingBpm(false);
                          }
                        }}
                        className="w-12 h-5 px-1 rounded border border-[#4A7396] bg-white text-[#1A2938] font-mono tabular-nums text-[10px] focus:outline-none focus:ring-1 focus:ring-[#4A7396]"
                      />
                      <span>BPM</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onDoubleClick={startEditingBpm}
                      onTouchEnd={handleBpmTouchEnd}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          startEditingBpm();
                        }
                      }}
                      title="Double-click or double-tap to set custom BPM (clear to follow DAW host)"
                      aria-label={`Tempo ${formattedBpm} BPM. Double-click to edit.`}
                      className="px-1 py-0.5 -mx-1 rounded hover:bg-[#1A2938]/8 hover:text-[#1A2938] transition-colors cursor-text focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#4A7396]"
                    >
                      {formattedBpm} BPM
                    </button>
                  )}
                </div>

                <PresetBar
                  presetName={presetName}
                  isPresetDirty={isPresetDirty}
                  userPresets={userPresets}
                  onRefreshUserPresets={onRefreshUserPresets}
                  onSelectFactoryPreset={onSelectFactoryPreset}
                  onSelectUserPreset={onSelectUserPreset}
                  onSaveUserPreset={onSaveUserPreset}
                  onDeleteUserPreset={onDeleteUserPreset}
                />
              </div>
            </div>

            {/* Right Trim Knob & Trails Switch Column */}
            <div className="flex flex-row md:flex-col items-center md:items-end justify-around md:justify-center gap-4">
              <RotaryKnob
                label="HIGH-PASS"
                value={params.highPass}
                min={30}
                max={800}
                step={5}
                skew={0.4}
                size="sm"
                defaultValue={DEFAULT_PARAMS.highPass}
                displayValue={hpFmt.value}
                unit={hpFmt.unit}
                onChange={(v) => onParamChange('highPass', v)}
                onGestureStart={() => onGestureStart('highPass')}
                onGestureEnd={() => onGestureEnd('highPass')}
              />

              <ToggleSwitch<boolean>
                label="TAILS"
                value={params.trails}
                options={[
                  { value: true, label: 'Trails' },
                  { value: false, label: 'Cut' },
                ]}
                onChange={(next) => {
                  onGestureStart('trails');
                  onParamChange('trails', next);
                  onGestureEnd('trails');
                }}
              />
            </div>
          </div>
        </div>

        {/* Lower Footswitch & MODULAR SOUND TECHNOLOGIES Brand Deck */}
        <div className="mt-4 px-4 sm:px-8 pb-1 grid grid-cols-3 items-center gap-4">
          <div className="flex justify-start">
            <Footswitch
              label="FREEZE"
              stateText={params.freeze ? 'Frozen' : 'Open'}
              active={params.freeze}
              ledTone="sky"
              onToggle={() => {
                onGestureStart('freeze');
                onParamChange('freeze', !params.freeze);
                onGestureEnd('freeze');
              }}
            />
          </div>

          {/* Dedicated MODULAR SOUND TECHNOLOGIES Branding Plate */}
          <div className="flex flex-col items-center justify-center">
            <div
              className={`px-4 py-2 rounded-[12px] border transition-colors ${
                logoSurface === 'dark'
                  ? 'bg-[#1A2938] border-[#101C27] shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_2px_6px_rgba(16,28,39,0.28)]'
                  : 'bg-[#F4EFE6]/95 border-[#B9C9D7] shadow-[inset_0_1px_0_rgba(255,255,255,0.92),0_2px_5px_rgba(26,41,56,0.12)]'
              }`}
            >
              <ModularSoundLogo surface={logoSurface} logoSrc={logoSrc} />
            </div>
          </div>

          <div className="flex justify-end">
            <Footswitch
              label="BYPASS"
              stateText={params.bypass ? 'Bypassed' : 'Engaged'}
              active={!params.bypass}
              ledTone="amber"
              onToggle={() => {
                onGestureStart('bypass');
                onParamChange('bypass', !params.bypass);
                onGestureEnd('bypass');
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
