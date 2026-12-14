#pragma once

#include <juce_audio_basics/juce_audio_basics.h>
#include <juce_dsp/juce_dsp.h>
#include <atomic>
#include <array>
#include <vector>

namespace mst {

struct TapeDelayParams {
    float delayTimeMs = 480.0f;
    bool  syncEnabled = false;
    int   syncDivisionIndex = 3; // 0:1/16, 1:1/8, 2:1/8D, 3:1/4, 4:1/4D, 5:1/2, 6:1/1, 7:1/8T, 8:1/4T
    float feedbackPercent = 58.0f;   // 0..99 %
    float wowRateHz = 0.4f;          // 0.1..1 Hz wow/flutter LFO rate
    float wowDepthMs = 1.0f;         // 0.5..2 ms read-pointer modulation depth
    float tapeSatPercent = 35.0f;    // 0..100 % feedback-path tape saturation
    float wearPercent = 42.0f;
    float toneCutoffHz = 6400.0f;
    float highPassHz = 95.0f;
    float mixPercent = 46.0f;
    int   stereoMode = 2;        // 0: Mono, 1: Ping-Pong, 2: Tape Dual
    bool  trailsEnabled = true;
    bool  freezeEnabled = false;
    bool  bypassed = false;
    double hostBpm = 120.0;
};

struct TapeMeterTelemetry {
    float inputLevel = 0.0f;
    float wetLevel = 0.0f;
    float erosionLevel = 0.0f;
    float loopPhase = 0.0f;
};

class TapeDecayDelay {
public:
    TapeDecayDelay() = default;

    void prepare(double sampleRate, int maxBlockSize);
    void reset();
    void process(juce::AudioBuffer<float>& buffer, const TapeDelayParams& params);

    TapeMeterTelemetry getTelemetry() const noexcept;

private:
    static float computeSyncedDelayMs(int divisionIndex, double bpm) noexcept;
    float readLinear(const std::vector<float>& line, float readPos) const noexcept;
    float saturateTape(float sample, float satNorm, float wearNorm) const noexcept;

    // Dual read-head crossfader: delay-time changes are rendered as a short
    // equal-power crossfade between the old and new tap instead of sweeping
    // the read pointer, so time changes never click or zip.
    struct CrossfadeTap {
        float activeSamples = 0.0f;
        float pendingSamples = 0.0f;
        float fadePos = 0.0f;   // 0..1
        bool  fading = false;
        void reset(float samples) noexcept { activeSamples = pendingSamples = samples; fadePos = 0.0f; fading = false; }
    };
    float nextNoiseSample() noexcept;

    struct OnePoleFilter {
        float z1 = 0.0f;
        void reset() noexcept { z1 = 0.0f; }

        inline float processLowPass(float input, float coeff) noexcept {
            z1 += coeff * (input - z1);
            return z1;
        }

        inline float processHighPass(float input, float coeff) noexcept {
            z1 += coeff * (input - z1);
            return input - z1;
        }
    };

    double currentSampleRate = 48000.0;
    int bufferSize = 0;
    int writeIndex = 0;

    std::vector<float> delayLineL;
    std::vector<float> delayLineR;

    // Smoothers (zero zipper noise / clickless parameter sweeps)
    CrossfadeTap tapL, tapR;
    float targetDelaySamplesL = 0.0f;
    float targetDelaySamplesR = 0.0f;
    float crossfadeInc = 0.0f;
    juce::SmoothedValue<float, juce::ValueSmoothingTypes::Linear> wowRateSmoothed;
    juce::SmoothedValue<float, juce::ValueSmoothingTypes::Linear> wowDepthSmoothed;
    juce::SmoothedValue<float, juce::ValueSmoothingTypes::Linear> tapeSatSmoothed;
    juce::SmoothedValue<float, juce::ValueSmoothingTypes::Linear> feedbackSmoothed;
    juce::SmoothedValue<float, juce::ValueSmoothingTypes::Linear> wearSmoothed;
    juce::SmoothedValue<float, juce::ValueSmoothingTypes::Linear> toneCoeffSmoothed;
    juce::SmoothedValue<float, juce::ValueSmoothingTypes::Linear> hpCoeffSmoothed;
    juce::SmoothedValue<float, juce::ValueSmoothingTypes::Linear> mixSmoothed;
    juce::SmoothedValue<float, juce::ValueSmoothingTypes::Linear> inputFeedGainSmoothed;
    juce::SmoothedValue<float, juce::ValueSmoothingTypes::Linear> wetOutputGainSmoothed;

    // Per-channel tape path filters
    OnePoleFilter toneLpfL, toneLpfR;
    OnePoleFilter wearDampLpfL, wearDampLpfR;
    OnePoleFilter hpFilterL, hpFilterR;
    OnePoleFilter dcBlockL, dcBlockR;
    OnePoleFilter driftNoiseL, driftNoiseR;
    OnePoleFilter hissFilterL, hissFilterR;

    // Wow & flutter LFO phases
    float wowPhaseL = 0.0f;
    float wowPhaseR = 1.15f;
    float flutterPhaseL = 0.0f;
    float flutterPhaseR = 2.05f;
    float loopPhaseAccum = 0.0f;

    // Oxide dropout envelope followers (Disintegration Loops erosion)
    float dropoutEnvL = 1.0f;
    float dropoutEnvR = 1.0f;
    float dropoutTargetL = 1.0f;
    float dropoutTargetR = 1.0f;
    int   dropoutHoldSamplesL = 0;
    int   dropoutHoldSamplesR = 0;

    // Fast deterministic xorshift32 PRNG (audio-thread safe, zero allocations)
    uint32_t rngState = 0x6D2B79F5u;

    // Lock-free telemetry
    std::atomic<float> meterInput { 0.0f };
    std::atomic<float> meterWet { 0.0f };
    std::atomic<float> meterErosion { 0.0f };
    std::atomic<float> meterLoopPhase { 0.0f };
};

} // namespace mst
