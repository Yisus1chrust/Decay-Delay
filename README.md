# Decay Delay — Modular Sound Technologies

Hybrid **JUCE 8 C++ DSP** + **React/Vite WebView** tape-degradation delay audio plugin inspired by William Basinski's *The Disintegration Loops*.

## Features
- **True C++ Tape-Degradation DSP (`Source/dsp/TapeDecayDelay.cpp`):** Cubic Hermite fractional delay line with smooth `juce::SmoothedValue` interpolation (zero zipper noise), progressive high-frequency oxide damping inside the feedback path, asymmetric magnetic tape saturation, dual-stage wow & flutter + drift, stochastic oxide flaking dropouts, Loop Freeze, and clickless Trails bypass.
- **DAW Tempo Sync & Stereo Routing:** Free time (`20–2000 ms`) or host BPM-locked subdivisions (`1/16` through `1/1`, dotted and triplets), with `Mono`, `Ping-Pong`, and `Tape Dual` routing.
- **Persistent State (`getStateInformation` / `setStateInformation`):** Full `AudioProcessorValueTreeState` plus embedded `<UIState>` metadata synced bi-directionally with the React WebView on every editor open/reopen or window switch.
- **Cross-Platform Asset Bundling:** React/Vite builds into `dist/`, is archived into `BinaryData::web_ui_zip` for sandbox-safe JUCE 8 `ResourceProvider` delivery, and is also copied into each target's `Resources/WebUI` directory.

## Local Build

```bash
# 1. Build React/Vite UI
npm ci
npm run build

# 2. Configure & build JUCE 8 targets (Standalone, VST3, and AU on macOS)
cmake -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build --config Release --parallel
```

## GitHub Actions CI/CD
Pushing to `main` or triggering **Build Decay Delay Plugins** under **Actions** builds and uploads downloadable artifacts for:
- **macOS Universal (`arm64` + `x86_64`):** `Decay Delay.app`, `Decay Delay.vst3`, `Decay Delay.component` (AU)
- **Windows x64 (WebView2 static-linked):** `Decay Delay.exe`, `Decay Delay.vst3`
- **Linux x64 (WebKitGTK 4.1):** Standalone binary, `Decay Delay.vst3`

## Custom Logo Graphic
Pass a PNG/SVG path to `<ModularSoundLogo logoSrc="/assets/your-logo.svg" />` in `src/components/ModularSoundLogo.tsx` (or replace the default geometric vector emblem) to render your custom **MODULAR SOUND TECHNOLOGIES** graphic on light cream or dark contrast surfaces.
