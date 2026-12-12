export type StereoModeIndex = 0 | 1 | 2;

export interface DecayDelayParams {
  delayTime: number;     // 20 - 2000 ms
  syncEnabled: boolean;
  syncDivision: number;  // 0..8
  feedback: number;      // 0 - 99 %
  wear: number;          // 0 - 100 %
  tone: number;          // 600 - 16000 Hz
  highPass: number;      // 30 - 800 Hz
  mix: number;           // 0 - 100 %
  stereoMode: StereoModeIndex; // 0: Mono, 1: Ping-Pong, 2: Tape Dual
  trails: boolean;
  freeze: boolean;
  bypass: boolean;
  wowRate: number;       // 0.1 - 1 Hz   (tape wow/flutter LFO rate)
  wowDepth: number;      // 0.5 - 2 ms   (read-pointer modulation depth)
  tapeSat: number;       // 0 - 100 %    (feedback-path saturation)
}

export interface PluginUiState {
  presetName: string;
  isPresetDirty?: boolean;
}

export interface UserPresetRecord {
  name: string;
  params: DecayDelayParams;
}

export interface FullPluginState {
  params: DecayDelayParams;
  ui: PluginUiState;
  hostBpm: number;
  revision?: number;
  userPresets?: UserPresetRecord[];
}

export interface PresetActionResult {
  ok: boolean;
  error?: string;
  state?: FullPluginState;
}

export interface MeterTelemetry {
  inputLevel: number;
  wetLevel: number;
  erosionLevel: number;
  loopPhase: number;
  hostBpm: number;
}

export interface SyncDivisionOption {
  index: number;
  label: string;
  multiplier: number; // relative to quarter note
}

export const SYNC_DIVISIONS: SyncDivisionOption[] = [
  { index: 0, label: '1/16', multiplier: 0.25 },
  { index: 1, label: '1/8', multiplier: 0.5 },
  { index: 2, label: '1/8D', multiplier: 0.75 },
  { index: 3, label: '1/4', multiplier: 1.0 },
  { index: 4, label: '1/4D', multiplier: 1.5 },
  { index: 5, label: '1/2', multiplier: 2.0 },
  { index: 6, label: '1/1', multiplier: 4.0 },
  { index: 7, label: '1/8T', multiplier: 1 / 3 },
  { index: 8, label: '1/4T', multiplier: 2 / 3 },
];

export const STEREO_MODES: { index: StereoModeIndex; label: string; short: string }[] = [
  { index: 0, label: 'Mono', short: 'MONO' },
  { index: 1, label: 'Ping-Pong', short: 'PING' },
  { index: 2, label: 'Tape Dual', short: 'DUAL' },
];

export const DEFAULT_PARAMS: DecayDelayParams = {
  delayTime: 480,
  syncEnabled: false,
  syncDivision: 3,
  feedback: 58,
  wear: 42,
  tone: 6400,
  highPass: 95,
  mix: 46,
  stereoMode: 2,
  trails: true,
  freeze: false,
  bypass: false,
  wowRate: 0.4,
  wowDepth: 1.0,
  tapeSat: 35,
};

export interface DecayDelayPreset {
  name: string;
  description: string;
  params: Partial<DecayDelayParams>;
}

export const FACTORY_PRESETS: DecayDelayPreset[] = [
  {
    name: 'DLP 1.1 Erosion',
    description: 'Slowly dissolving reel-to-reel loop with dusty oxide rolloff',
    params: {
      delayTime: 480,
      syncEnabled: false,
      feedback: 62,
      wear: 46,
      tone: 5800,
      highPass: 110,
      mix: 48,
      stereoMode: 2,
      trails: true,
      freeze: false,
    },
  },
  {
    name: 'Morning Dust',
    description: 'Warm dotted-eighth tape shimmer with delicate wow drift',
    params: {
      delayTime: 375,
      syncEnabled: true,
      syncDivision: 2,
      feedback: 52,
      wear: 34,
      tone: 7900,
      highPass: 85,
      mix: 40,
      stereoMode: 1,
      trails: true,
      freeze: false,
    },
  },
  {
    name: 'Broken Reel',
    description: 'Heavy magnetic saturation, oxide flaking, and deep capstan warble',
    params: {
      delayTime: 740,
      syncEnabled: false,
      feedback: 82,
      wear: 84,
      tone: 2400,
      highPass: 210,
      mix: 58,
      stereoMode: 2,
      trails: true,
      freeze: false,
    },
  },
  {
    name: 'Cream Tape Slap',
    description: 'Short studio tape echo for crisp acoustic and guitar thickening',
    params: {
      delayTime: 118,
      syncEnabled: false,
      feedback: 26,
      wear: 22,
      tone: 9600,
      highPass: 120,
      mix: 34,
      stereoMode: 0,
      trails: true,
      freeze: false,
    },
  },
  {
    name: 'Cathedral Decay',
    description: 'Long cavernous dual-head feedback horizon that melts into haze',
    params: {
      delayTime: 1280,
      syncEnabled: false,
      feedback: 88,
      wear: 64,
      tone: 3200,
      highPass: 150,
      mix: 62,
      stereoMode: 2,
      trails: true,
      freeze: false,
    },
  },
  {
    name: 'Studio Clean Echo',
    description: 'Pristine quarter-note stereo repeat with subtle analog warmth',
    params: {
      delayTime: 500,
      syncEnabled: true,
      syncDivision: 3,
      feedback: 42,
      wear: 10,
      tone: 12400,
      highPass: 60,
      mix: 36,
      stereoMode: 1,
      trails: true,
      freeze: false,
    },
  },
];

export function computeEffectiveDelayMs(params: DecayDelayParams, hostBpm: number): number {
  if (!params.syncEnabled) {
    return params.delayTime;
  }
  const safeBpm = Math.max(30, Math.min(300, hostBpm || 120));
  const div = SYNC_DIVISIONS[params.syncDivision] ?? SYNC_DIVISIONS[3];
  return Math.max(20, Math.min(3800, (60000 / safeBpm) * div.multiplier));
}
