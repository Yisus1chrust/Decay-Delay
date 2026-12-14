import React, { useCallback, useEffect, useState } from 'react';
import {
  DEFAULT_PARAMS,
  FACTORY_PRESETS,
  type DecayDelayParams,
  type FullPluginState,
  type MeterTelemetry,
  type PresetActionResult,
  type UserPresetRecord,
} from './types/plugin';
import {
  getJuceInitialState,
  juceBridge,
  loadLocalState,
  saveLocalState,
  syncStateToJuce,
} from './bridge/juceBridge';
import { DecayDelayPedal } from './components/DecayDelayPedal';
import { DESIGN_H, ViewportScaler } from './components/ViewportScaler';

export default function App() {
  const isNativeJuce = juceBridge.isNative();

  const initial = loadLocalState();
  const [params, setParams] = useState<DecayDelayParams>(initial.params);
  const [presetName, setPresetName] = useState<string>(initial.ui.presetName);
  const [isPresetDirty, setIsPresetDirty] = useState<boolean>(Boolean(initial.ui.isPresetDirty));
  const [userPresets, setUserPresets] = useState<UserPresetRecord[]>(initial.userPresets ?? []);
  const [hostBpm, setHostBpm] = useState<number>(initial.hostBpm);
  const [telemetry, setTelemetry] = useState<MeterTelemetry>({
    inputLevel: 0,
    wetLevel: 0,
    erosionLevel: 0,
    loopPhase: 0,
    hostBpm: 120,
  });

  const applyFullState = useCallback((full: FullPluginState) => {
    setParams(full.params);
    setPresetName(full.ui.presetName);
    setIsPresetDirty(Boolean(full.ui.isPresetDirty));
    setHostBpm(full.hostBpm);
    if (full.userPresets) {
      setUserPresets(full.userPresets);
    }
  }, []);

  // Sync full persistent state + disk-scanned user presets on mount & DAW window reopen/switch
  useEffect(() => {
    let mounted = true;

    void getJuceInitialState().then((full) => {
      if (!mounted) return;
      applyFullState(full);
    });

    const unsubState = juceBridge.onStateSync((full) => {
      applyFullState(full);
    });

    const unsubMeter = juceBridge.onMeterUpdate((m) => {
      setTelemetry(m);
      if (m.hostBpm >= 30 && m.hostBpm <= 300) {
        setHostBpm(m.hostBpm);
      }
    });

    return () => {
      mounted = false;
      unsubState();
      unsubMeter();
    };
  }, [applyFullState]);

  // Mirror state locally when running outside native JUCE runtime
  useEffect(() => {
    if (!isNativeJuce) {
      saveLocalState({
        params,
        ui: { presetName, isPresetDirty },
        hostBpm,
      });
    }
  }, [params, presetName, isPresetDirty, hostBpm, isNativeJuce]);

  const handleParamChange = useCallback(
    <K extends keyof DecayDelayParams>(key: K, value: DecayDelayParams[K]) => {
      setParams((prev) => ({ ...prev, [key]: value }));
      setIsPresetDirty(true);
      syncStateToJuce({ params: { [key]: value } as Partial<DecayDelayParams> });
    },
    []
  );

  const handleGestureStart = useCallback((key: keyof DecayDelayParams) => {
    juceBridge.beginGesture(key);
  }, []);

  const handleGestureEnd = useCallback((key: keyof DecayDelayParams) => {
    juceBridge.endGesture(key);
  }, []);

  const handleRefreshUserPresets = useCallback(async () => {
    const list = await juceBridge.listUserPresets();
    setUserPresets(list);
  }, []);

  const handleSelectFactoryPreset = useCallback(
    async (presetIndex: number) => {
      const preset = FACTORY_PRESETS[presetIndex];
      if (!preset) return;

      const nextParams: DecayDelayParams = {
        ...DEFAULT_PARAMS,
        ...preset.params,
      };

      setParams(nextParams);
      setPresetName(preset.name);
      setIsPresetDirty(false);

      if (juceBridge.isNative()) {
        const synced = await juceBridge.applyPreset(preset.name, preset.params);
        if (synced) applyFullState(synced);
      }
    },
    [applyFullState]
  );

  const handleSelectUserPreset = useCallback(
    async (name: string): Promise<PresetActionResult> => {
      const res = await juceBridge.loadUserPreset(name, hostBpm);
      if (res.ok && res.state) {
        applyFullState(res.state);
      }
      return res;
    },
    [hostBpm, applyFullState]
  );

  const handleSaveUserPreset = useCallback(
    async (name: string): Promise<PresetActionResult> => {
      const res = await juceBridge.saveUserPreset(name, params, hostBpm);
      if (res.ok && res.state) {
        applyFullState(res.state);
      }
      return res;
    },
    [params, hostBpm, applyFullState]
  );

  const handleDeleteUserPreset = useCallback(
    async (name: string): Promise<PresetActionResult> => {
      const res = await juceBridge.deleteUserPreset(name, params, presetName, hostBpm);
      if (res.ok && res.state) {
        applyFullState(res.state);
      }
      return res;
    },
    [params, presetName, hostBpm, applyFullState]
  );

  const handleBpmChange = useCallback(async (nextBpm: number) => {
    if (nextBpm >= 30 && nextBpm <= 300) {
      setHostBpm(nextBpm);
    }
    const resolved = await juceBridge.setManualBpm(nextBpm);
    if (resolved !== null && resolved >= 30 && resolved <= 300) {
      setHostBpm(resolved);
    }
  }, []);

  return (
    <ViewportScaler>
    <main className="w-full bg-[#EBF0F4] flex items-center justify-center p-3 sm:p-5" style={{ minHeight: DESIGN_H }}>
      <DecayDelayPedal
        params={params}
        presetName={presetName}
        isPresetDirty={isPresetDirty}
        userPresets={userPresets}
        hostBpm={hostBpm}
        telemetry={telemetry}
        onParamChange={handleParamChange}
        onGestureStart={handleGestureStart}
        onGestureEnd={handleGestureEnd}
        onBpmChange={handleBpmChange}
        onRefreshUserPresets={handleRefreshUserPresets}
        onSelectFactoryPreset={handleSelectFactoryPreset}
        onSelectUserPreset={handleSelectUserPreset}
        onSaveUserPreset={handleSaveUserPreset}
        onDeleteUserPreset={handleDeleteUserPreset}
      />
    </main>
    </ViewportScaler>
  );
}
