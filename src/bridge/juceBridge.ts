import {
  DEFAULT_PARAMS,
  type DecayDelayParams,
  type FullPluginState,
  type MeterTelemetry,
  type PresetActionResult,
  type UserPresetRecord,
} from '../types/plugin';

interface JuceBackendApi {
  addEventListener: (eventId: string, callback: (payload: unknown) => void) => [string, number];
  removeEventListener: (token: [string, number]) => void;
  emitEvent: (eventId: string, payload: unknown) => void;
}

declare global {
  interface Window {
    __JUCE__?: {
      backend?: JuceBackendApi;
    };
  }
}

const LOCAL_STORAGE_KEY = 'mst_decay_delay_state_v1';
const LOCAL_USER_PRESETS_KEY = 'mst_decay_delay_user_presets_v1';

let nextPromiseId = 1;
const pendingNativeCalls = new Map<number, (result: unknown) => void>();
let completionListenerInstalled = false;

export function isJuceWebView(): boolean {
  return typeof window !== 'undefined' && Boolean(window.__JUCE__?.backend);
}

function ensureNativeCompletionListener(): void {
  if (completionListenerInstalled || !isJuceWebView()) return;
  completionListenerInstalled = true;

  window.__JUCE__!.backend!.addEventListener('__juce__complete', (raw: unknown) => {
    const payload = raw as { promiseId?: number; result?: unknown } | null;
    if (!payload || typeof payload.promiseId !== 'number') return;
    const resolver = pendingNativeCalls.get(payload.promiseId);
    if (resolver) {
      pendingNativeCalls.delete(payload.promiseId);
      resolver(payload.result);
    }
  });
}

function invokeJuceNative<T = unknown>(name: string, params: unknown[] = []): Promise<T | null> {
  if (!isJuceWebView()) {
    return Promise.resolve(null);
  }
  ensureNativeCompletionListener();

  return new Promise<T | null>((resolve) => {
    const resultId = nextPromiseId++;
    pendingNativeCalls.set(resultId, (res) => resolve(res as T));
    try {
      window.__JUCE__!.backend!.emitEvent('__juce__invoke', {
        name,
        params,
        resultId,
      });
    } catch {
      pendingNativeCalls.delete(resultId);
      resolve(null);
    }
  });
}

function normalizeParams(raw: unknown): DecayDelayParams {
  const rawParams = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    delayTime: typeof rawParams.delayTime === 'number' ? rawParams.delayTime : DEFAULT_PARAMS.delayTime,
    syncEnabled: typeof rawParams.syncEnabled === 'boolean' ? rawParams.syncEnabled : DEFAULT_PARAMS.syncEnabled,
    syncDivision: typeof rawParams.syncDivision === 'number' ? Math.round(rawParams.syncDivision) : DEFAULT_PARAMS.syncDivision,
    feedback: typeof rawParams.feedback === 'number' ? rawParams.feedback : DEFAULT_PARAMS.feedback,
    wear: typeof rawParams.wear === 'number' ? rawParams.wear : DEFAULT_PARAMS.wear,
    tone: typeof rawParams.tone === 'number' ? rawParams.tone : DEFAULT_PARAMS.tone,
    highPass: typeof rawParams.highPass === 'number' ? rawParams.highPass : DEFAULT_PARAMS.highPass,
    mix: typeof rawParams.mix === 'number' ? rawParams.mix : DEFAULT_PARAMS.mix,
    stereoMode:
      rawParams.stereoMode === 0 || rawParams.stereoMode === 1 || rawParams.stereoMode === 2
        ? rawParams.stereoMode
        : DEFAULT_PARAMS.stereoMode,
    trails: typeof rawParams.trails === 'boolean' ? rawParams.trails : DEFAULT_PARAMS.trails,
    freeze: typeof rawParams.freeze === 'boolean' ? rawParams.freeze : DEFAULT_PARAMS.freeze,
    bypass: typeof rawParams.bypass === 'boolean' ? rawParams.bypass : DEFAULT_PARAMS.bypass,
    wowRate: typeof rawParams.wowRate === 'number' ? rawParams.wowRate : DEFAULT_PARAMS.wowRate,
    wowDepth: typeof rawParams.wowDepth === 'number' ? rawParams.wowDepth : DEFAULT_PARAMS.wowDepth,
    tapeSat: typeof rawParams.tapeSat === 'number' ? rawParams.tapeSat : DEFAULT_PARAMS.tapeSat,
  };
}

function normalizeUserPresetsList(raw: unknown): UserPresetRecord[] {
  if (!Array.isArray(raw)) return [];
  const list: UserPresetRecord[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const name = typeof obj.name === 'string' ? obj.name.trim() : '';
    if (!name) continue;
    list.push({
      name,
      params: normalizeParams(obj.params),
    });
  }
  return list.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
}

function normalizeIncomingState(raw: unknown): FullPluginState | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const rawUi = (obj.ui ?? {}) as Record<string, unknown>;

  return {
    params: normalizeParams(obj.params),
    ui: {
      presetName: typeof rawUi.presetName === 'string' ? rawUi.presetName : 'DLP 1.1 Erosion',
      isPresetDirty: typeof rawUi.isPresetDirty === 'boolean' ? rawUi.isPresetDirty : false,
    },
    hostBpm: typeof obj.hostBpm === 'number' && obj.hostBpm >= 30 ? obj.hostBpm : 120,
    revision: typeof obj.revision === 'number' ? obj.revision : undefined,
    userPresets: Array.isArray(obj.userPresets) ? normalizeUserPresetsList(obj.userPresets) : undefined,
  };
}

function loadLocalUserPresets(): UserPresetRecord[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_USER_PRESETS_KEY);
    if (raw) {
      return normalizeUserPresetsList(JSON.parse(raw));
    }
  } catch {
    // Ignore storage read errors
  }
  return [];
}

function saveLocalUserPresets(presets: UserPresetRecord[]): void {
  try {
    window.localStorage.setItem(LOCAL_USER_PRESETS_KEY, JSON.stringify(presets));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadLocalState(): FullPluginState {
  const userPresets = loadLocalUserPresets();
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) {
      const parsed = normalizeIncomingState(JSON.parse(raw));
      if (parsed) {
        return { ...parsed, userPresets };
      }
    }
  } catch {
    // Ignore storage access errors in restricted contexts
  }
  return {
    params: { ...DEFAULT_PARAMS },
    ui: { presetName: 'DLP 1.1 Erosion', isPresetDirty: false },
    hostBpm: 120,
    userPresets,
  };
}

export function saveLocalState(state: FullPluginState): void {
  try {
    window.localStorage.setItem(
      LOCAL_STORAGE_KEY,
      JSON.stringify({
        params: state.params,
        ui: state.ui,
        hostBpm: state.hostBpm,
      })
    );
  } catch {
    // Ignore quota errors
  }
}

/** Invoke a registered JUCE native function (resolves null outside the plugin). */
export function callNative<T = unknown>(name: string, ...params: unknown[]): Promise<T | null> {
  return invokeJuceNative<T>(name, params);
}

/** Full plugin state from JUCE on load (falls back to localStorage in a browser). */
export async function getJuceInitialState(): Promise<FullPluginState> {
  if (isJuceWebView()) {
    const res = await invokeJuceNative('requestFullState', []);
    const normalized = normalizeIncomingState(res);
    if (normalized) return normalized;
  }
  return loadLocalState();
}

/** Push changed UI state (parameters and/or preset name) to the processor. */
export function syncStateToJuce(state: {
  params?: Partial<DecayDelayParams>;
  ui?: { presetName?: string };
}): void {
  if (!isJuceWebView()) return;
  if (state.params) {
    for (const [key, value] of Object.entries(state.params)) {
      if (value !== undefined) void invokeJuceNative('setParameter', [key, value]);
    }
  }
  if (state.ui?.presetName !== undefined) {
    void invokeJuceNative('setUiState', ['presetName', state.ui.presetName]);
  }
}

async function loadNativePresetLibrary(): Promise<UserPresetRecord[]> {
  return normalizeUserPresetsList(await callNative('loadPresets'));
}

async function saveNativePresetLibrary(list: UserPresetRecord[]): Promise<boolean> {
  return Boolean(await callNative<boolean>('savePresets', list));
}

export const juceBridge = {
  isNative: isJuceWebView,

  requestFullState: getJuceInitialState,

  setParameter<K extends keyof DecayDelayParams>(paramId: K, value: DecayDelayParams[K]): void {
    if (isJuceWebView()) {
      void invokeJuceNative('setParameter', [paramId, value]);
    }
  },

  beginGesture(paramId: keyof DecayDelayParams): void {
    if (isJuceWebView()) {
      void invokeJuceNative('beginGesture', [paramId]);
    }
  },

  endGesture(paramId: keyof DecayDelayParams): void {
    if (isJuceWebView()) {
      void invokeJuceNative('endGesture', [paramId]);
    }
  },

  setUiState(key: string, value: string | number | boolean): void {
    if (isJuceWebView()) {
      void invokeJuceNative('setUiState', [key, value]);
    }
  },

  async setManualBpm(bpm: number): Promise<number | null> {
    if (isJuceWebView()) {
      const res = await invokeJuceNative<number>('setManualBpm', [bpm]);
      return typeof res === 'number' ? res : null;
    }
    return bpm >= 30 && bpm <= 300 ? bpm : 120;
  },

  async applyPreset(presetName: string, params: Partial<DecayDelayParams>): Promise<FullPluginState | null> {
    if (isJuceWebView()) {
      const res = await invokeJuceNative('applyPreset', [presetName, params]);
      return normalizeIncomingState(res);
    }
    return null;
  },

  async listUserPresets(): Promise<UserPresetRecord[]> {
    if (isJuceWebView()) {
      return loadNativePresetLibrary();
    }
    return loadLocalUserPresets();
  },

  async saveUserPreset(presetName: string, currentParams: DecayDelayParams, hostBpm: number): Promise<PresetActionResult> {
    const trimmed = presetName.trim();
    if (!trimmed) {
      return { ok: false, error: 'Please enter a preset name.' };
    }

    if (isJuceWebView()) {
      const library = await loadNativePresetLibrary();
      const nextLib = [
        ...library.filter((p) => p.name.toLowerCase() !== trimmed.toLowerCase()),
        { name: trimmed, params: { ...currentParams } },
      ].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
      if (!(await saveNativePresetLibrary(nextLib))) {
        return { ok: false, error: 'Could not write the preset library.' };
      }
      syncStateToJuce({ ui: { presetName: trimmed } });
      return {
        ok: true,
        state: { params: { ...currentParams }, ui: { presetName: trimmed, isPresetDirty: false }, hostBpm, userPresets: nextLib },
      };
    }

    const existing = loadLocalUserPresets();
    const filtered = existing.filter((p) => p.name.toLowerCase() !== trimmed.toLowerCase());
    const nextList = [...filtered, { name: trimmed, params: { ...currentParams } }].sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
    );
    saveLocalUserPresets(nextList);
    const nextState: FullPluginState = {
      params: { ...currentParams },
      ui: { presetName: trimmed, isPresetDirty: false },
      hostBpm,
      userPresets: nextList,
    };
    saveLocalState(nextState);
    return { ok: true, state: nextState };
  },

  async loadUserPreset(presetName: string, hostBpm: number): Promise<PresetActionResult> {
    const trimmed = presetName.trim();
    if (isJuceWebView()) {
      const library = await loadNativePresetLibrary();
      const found = library.find((p) => p.name.toLowerCase() === trimmed.toLowerCase());
      if (!found) return { ok: false, error: 'Preset not found.' };
      const synced = normalizeIncomingState(await invokeJuceNative('applyPreset', [found.name, found.params]));
      return {
        ok: true,
        state: synced
          ? { ...synced, userPresets: library }
          : { params: { ...found.params }, ui: { presetName: found.name, isPresetDirty: false }, hostBpm, userPresets: library },
      };
    }

    const existing = loadLocalUserPresets();
    const match = existing.find((p) => p.name.toLowerCase() === trimmed.toLowerCase());
    if (!match) {
      return { ok: false, error: 'Preset not found.' };
    }
    const nextState: FullPluginState = {
      params: { ...match.params },
      ui: { presetName: match.name, isPresetDirty: false },
      hostBpm,
      userPresets: existing,
    };
    saveLocalState(nextState);
    return { ok: true, state: nextState };
  },

  async deleteUserPreset(
    presetName: string,
    currentParams: DecayDelayParams,
    activePresetName: string,
    hostBpm: number
  ): Promise<PresetActionResult> {
    const trimmed = presetName.trim();
    if (isJuceWebView()) {
      const library = await loadNativePresetLibrary();
      const nextLib = library.filter((p) => p.name.toLowerCase() !== trimmed.toLowerCase());
      if (!(await saveNativePresetLibrary(nextLib))) {
        return { ok: false, error: 'Could not write the preset library.' };
      }
      const wasActiveNative = activePresetName.trim().toLowerCase() === trimmed.toLowerCase();
      if (wasActiveNative) syncStateToJuce({ ui: { presetName: 'Custom' } });
      return {
        ok: true,
        state: {
          params: { ...currentParams },
          ui: { presetName: wasActiveNative ? 'Custom' : activePresetName, isPresetDirty: wasActiveNative },
          hostBpm,
          userPresets: nextLib,
        },
      };
    }

    const existing = loadLocalUserPresets();
    const nextList = existing.filter((p) => p.name.toLowerCase() !== trimmed.toLowerCase());
    saveLocalUserPresets(nextList);
    const wasActive = activePresetName.trim().toLowerCase() === trimmed.toLowerCase();
    const nextState: FullPluginState = {
      params: { ...currentParams },
      ui: {
        presetName: wasActive ? 'Custom' : activePresetName,
        isPresetDirty: wasActive ? true : false,
      },
      hostBpm,
      userPresets: nextList,
    };
    saveLocalState(nextState);
    return { ok: true, state: nextState };
  },

  onStateSync(callback: (state: FullPluginState) => void): () => void {
    if (!isJuceWebView()) return () => {};
    const backend = window.__JUCE__!.backend!;
    const handler = (raw: unknown) => {
      const normalized = normalizeIncomingState(raw);
      if (normalized) callback(normalized);
    };
    // stateRestored: host recalled a session/preset; masterState: periodic master snapshot
    const tokens = ['stateSync', 'stateRestored', 'masterState'].map((evt) =>
      backend.addEventListener(evt, handler)
    );
    return () => {
      for (const t of tokens) {
        try {
          window.__JUCE__?.backend?.removeEventListener(t);
        } catch {
          // Ignore teardown error
        }
      }
    };
  },

  onMeterUpdate(callback: (meter: MeterTelemetry) => void): () => void {
    if (!isJuceWebView()) return () => {};
    const token = window.__JUCE__!.backend!.addEventListener('meterUpdate', (raw) => {
      if (!raw || typeof raw !== 'object') return;
      const m = raw as Record<string, unknown>;
      callback({
        inputLevel: typeof m.inputLevel === 'number' ? m.inputLevel : 0,
        wetLevel: typeof m.wetLevel === 'number' ? m.wetLevel : 0,
        erosionLevel: typeof m.erosionLevel === 'number' ? m.erosionLevel : 0,
        loopPhase: typeof m.loopPhase === 'number' ? m.loopPhase : 0,
        hostBpm: typeof m.hostBpm === 'number' ? m.hostBpm : 120,
      });
    });
    return () => {
      try {
        window.__JUCE__?.backend?.removeEventListener(token);
      } catch {
        // Ignore teardown error
      }
    };
  },
};
