#include "TapeDecayDelay.h"
#include <algorithm>
#include <cmath>

namespace mst {

namespace {
constexpr float kTwoPi = 6.28318530717958647692f;
constexpr float kMaxDelaySeconds = 4.25f;

inline float cutoffToOnePoleCoeff(float cutoffHz, double sampleRate) noexcept {
    const float clamped = std::clamp(cutoffHz, 20.0f, static_cast<float>(sampleRate * 0.45));
    const float x = std::exp(-kTwoPi * clamped / static_cast<float>(sampleRate));
    return 1.0f - x;
}
} // namespace

void TapeDecayDelay::prepare(double sampleRate, int /*maxBlockSize*/) {
    currentSampleRate = std::max(8000.0, sampleRate);
    bufferSize = static_cast<int>(std::ceil(currentSampleRate * kMaxDelaySeconds)) + 16;

    delayLineL.assign(static_cast<size_t>(bufferSize), 0.0f);
    delayLineR.assign(static_cast<size_t>(bufferSize), 0.0f);
    writeIndex = 0;

    // Smooth times calibrated for tactile, zipper-free sweeps & musical tape inertia
    delaySamplesSmoothedL.reset(currentSampleRate, 0.045);
    delaySamplesSmoothedR.reset(currentSampleRate, 0.045);
    feedbackSmoothed.reset(currentSampleRate, 0.018);
    wearSmoothed.reset(currentSampleRate, 0.025);
    toneCoeffSmoothed.reset(currentSampleRate, 0.015);
    hpCoeffSmoothed.reset(currentSampleRate, 0.015);
    mixSmoothed.reset(currentSampleRate, 0.015);
    inputFeedGainSmoothed.reset(currentSampleRate, 0.015);
    wetOutputGainSmoothed.reset(currentSampleRate, 0.015);

    const float defaultSamples = static_cast<float>(0.48 * currentSampleRate);
    delaySamplesSmoothedL.setCurrentAndTargetValue(defaultSamples);
    delaySamplesSmoothedR.setCurrentAndTargetValue(defaultSamples);
    feedbackSmoothed.setCurrentAndTargetValue(0.58f);
    wearSmoothed.setCurrentAndTargetValue(0.42f);
    toneCoeffSmoothed.setCurrentAndTargetValue(cutoffToOnePoleCoeff(6400.0f, currentSampleRate));
    hpCoeffSmoothed.setCurrentAndTargetValue(cutoffToOnePoleCoeff(95.0f, currentSampleRate));
    mixSmoothed.setCurrentAndTargetValue(0.46f);
    inputFeedGainSmoothed.setCurrentAndTargetValue(1.0f);
    wetOutputGainSmoothed.setCurrentAndTargetValue(1.0f);

    reset();
}

void TapeDecayDelay::reset() {
    std::fill(delayLineL.begin(), delayLineL.end(), 0.0f);
    std::fill(delayLineR.begin(), delayLineR.end(), 0.0f);
    writeIndex = 0;

    toneLpfL.reset();
    toneLpfR.reset();
    wearDampLpfL.reset();
    wearDampLpfR.reset();
    hpFilterL.reset();
    hpFilterR.reset();
    dcBlockL.reset();
    dcBlockR.reset();
    driftNoiseL.reset();
    driftNoiseR.reset();
    hissFilterL.reset();
    hissFilterR.reset();

    dropoutEnvL = 1.0f;
    dropoutEnvR = 1.0f;
    dropoutTargetL = 1.0f;
    dropoutTargetR = 1.0f;
    dropoutHoldSamplesL = 0;
    dropoutHoldSamplesR = 0;
    loopPhaseAccum = 0.0f;

    meterInput.store(0.0f, std::memory_order_relaxed);
    meterWet.store(0.0f, std::memory_order_relaxed);
    meterErosion.store(0.0f, std::memory_order_relaxed);
}

float TapeDecayDelay::computeSyncedDelayMs(int divisionIndex, double bpm) noexcept {
    const double safeBpm = std::clamp(bpm, 30.0, 300.0);
    const double quarterMs = 60000.0 / safeBpm;
    static constexpr std::array<double, 9> kMultipliers = {
        0.25,       // 0: 1/16
        0.5,        // 1: 1/8
        0.75,       // 2: 1/8D
        1.0,        // 3: 1/4
        1.5,        // 4: 1/4D
        2.0,        // 5: 1/2
        4.0,        // 6: 1/1
        1.0 / 3.0,  // 7: 1/8T
        2.0 / 3.0   // 8: 1/4T
    };
    const int idx = std::clamp(divisionIndex, 0, static_cast<int>(kMultipliers.size() - 1));
    return static_cast<float>(std::clamp(quarterMs * kMultipliers[static_cast<size_t>(idx)], 20.0, 3800.0));
}

float TapeDecayDelay::readCubicHermite(const std::vector<float>& line, float readPos) const noexcept {
    while (readPos < 0.0f)
        readPos += static_cast<float>(bufferSize);
    while (readPos >= static_cast<float>(bufferSize))
        readPos -= static_cast<float>(bufferSize);

    const int i1 = static_cast<int>(readPos);
    const float frac = readPos - static_cast<float>(i1);

    const int i0 = (i1 - 1 + bufferSize) % bufferSize;
    const int i2 = (i1 + 1) % bufferSize;
    const int i3 = (i1 + 2) % bufferSize;

    const float y0 = line[static_cast<size_t>(i0)];
    const float y1 = line[static_cast<size_t>(i1)];
    const float y2 = line[static_cast<size_t>(i2)];
    const float y3 = line[static_cast<size_t>(i3)];

    const float c0 = y1;
    const float c1 = 0.5f * (y2 - y0);
    const float c2 = y0 - 2.5f * y1 + 2.0f * y2 - 0.5f * y3;
    const float c3 = 0.5f * (y3 - y0) + 1.5f * (y1 - y2);

    return ((c3 * frac + c2) * frac + c1) * frac + c0;
}

float TapeDecayDelay::saturateTape(float sample, float wearNorm) noexcept {
    // Asymmetric magnetic tape hysteresis + soft ceiling for musical self-oscillation
    const float drive = 1.05f + wearNorm * 2.35f;
    const float bias = 0.045f * wearNorm;
    const float shaped = std::tanh(drive * (sample + bias)) - std::tanh(drive * bias);
    const float compensated = shaped / (0.85f + 0.42f * wearNorm);
    return std::clamp(compensated, -1.25f, 1.25f);
}

float TapeDecayDelay::nextNoiseSample() noexcept {
    uint32_t x = rngState;
    x ^= x << 13;
    x ^= x >> 17;
    x ^= x << 5;
    rngState = x;
    return (static_cast<float>(x) * (1.0f / 2147483648.0f)) - 1.0f;
}

void TapeDecayDelay::process(juce::AudioBuffer<float>& buffer, const TapeDelayParams& params) {
    juce::ScopedNoDenormals noDenormals;

    const int numSamples = buffer.getNumSamples();
    const int numChannels = buffer.getNumChannels();
    if (numSamples <= 0 || numChannels <= 0 || bufferSize <= 0)
        return;

    const float targetMs = params.syncEnabled
        ? computeSyncedDelayMs(params.syncDivisionIndex, params.hostBpm)
        : std::clamp(params.delayTimeMs, 20.0f, 2000.0f);

    const float baseSamples = std::clamp(
        targetMs * 0.001f * static_cast<float>(currentSampleRate),
        64.0f,
        static_cast<float>(bufferSize - 32)
    );

    // Tape Dual applies an authentic subtle dual-head spacing offset (~6.5%)
    const float rightOffsetRatio = (params.stereoMode == 2) ? 1.065f : 1.0f;
    const float targetSamplesR = std::clamp(
        baseSamples * rightOffsetRatio,
        64.0f,
        static_cast<float>(bufferSize - 32)
    );

    delaySamplesSmoothedL.setTargetValue(baseSamples);
    delaySamplesSmoothedR.setTargetValue(targetSamplesR);

    const float effectiveFeedback = params.freezeEnabled
        ? 0.992f
        : std::clamp(params.feedbackPercent * 0.01f, 0.0f, 1.10f);
    feedbackSmoothed.setTargetValue(effectiveFeedback);

    const float targetWear = std::clamp(params.wearPercent * 0.01f, 0.0f, 1.0f);
    wearSmoothed.setTargetValue(targetWear);

    toneCoeffSmoothed.setTargetValue(cutoffToOnePoleCoeff(params.toneCutoffHz, currentSampleRate));
    hpCoeffSmoothed.setTargetValue(cutoffToOnePoleCoeff(params.highPassHz, currentSampleRate));
    mixSmoothed.setTargetValue(std::clamp(params.mixPercent * 0.01f, 0.0f, 1.0f));

    // Clean bypass + Trails + Freeze feed control
    const float targetInputFeed = (params.bypassed || params.freezeEnabled) ? 0.0f : 1.0f;
    const float targetWetOut = (params.bypassed && !params.trailsEnabled) ? 0.0f : 1.0f;
    inputFeedGainSmoothed.setTargetValue(targetInputFeed);
    wetOutputGainSmoothed.setTargetValue(targetWetOut);

    const float invSampleRate = 1.0f / static_cast<float>(currentSampleRate);
    const float wowIncL = kTwoPi * 0.37f * invSampleRate;
    const float wowIncR = kTwoPi * 0.43f * invSampleRate;
    const float flutterIncL = kTwoPi * 5.20f * invSampleRate;
    const float flutterIncR = kTwoPi * 5.65f * invSampleRate;
    const float driftCoeff = cutoffToOnePoleCoeff(2.2f, currentSampleRate);
    const float dcBlockCoeff = cutoffToOnePoleCoeff(16.0f, currentSampleRate);
    const float hissCoeff = cutoffToOnePoleCoeff(3800.0f, currentSampleRate);
    const float dropoutSmooth = cutoffToOnePoleCoeff(42.0f, currentSampleRate);

    float* leftPtr = buffer.getWritePointer(0);
    float* rightPtr = (numChannels > 1) ? buffer.getWritePointer(1) : nullptr;

    float blockInSq = 0.0f;
    float blockWetSq = 0.0f;
    float blockErosionSum = 0.0f;

    for (int i = 0; i < numSamples; ++i) {
        const float dryL = leftPtr[i];
        const float dryR = (rightPtr != nullptr) ? rightPtr[i] : dryL;

        const float dSamplesL = delaySamplesSmoothedL.getNextValue();
        const float dSamplesR = delaySamplesSmoothedR.getNextValue();
        const float fb = feedbackSmoothed.getNextValue();
        const float wear = wearSmoothed.getNextValue();
        const float toneCoeff = toneCoeffSmoothed.getNextValue();
        const float hpCoeff = hpCoeffSmoothed.getNextValue();
        const float mix = mixSmoothed.getNextValue();
        const float inFeed = inputFeedGainSmoothed.getNextValue();
        const float wetOutGate = wetOutputGainSmoothed.getNextValue();

        // Advance wow & flutter modulators
        wowPhaseL += wowIncL;
        if (wowPhaseL >= kTwoPi) wowPhaseL -= kTwoPi;
        wowPhaseR += wowIncR;
        if (wowPhaseR >= kTwoPi) wowPhaseR -= kTwoPi;
        flutterPhaseL += flutterIncL;
        if (flutterPhaseL >= kTwoPi) flutterPhaseL -= kTwoPi;
        flutterPhaseR += flutterIncR;
        if (flutterPhaseR >= kTwoPi) flutterPhaseR -= kTwoPi;

        const float nL = nextNoiseSample();
        const float nR = nextNoiseSample();
        const float driftL = driftNoiseL.processLowPass(nL, driftCoeff);
        const float driftR = driftNoiseR.processLowPass(nR, driftCoeff);

        const float wowDepthSamples = (0.00025f + wear * wear * 0.0048f) * static_cast<float>(currentSampleRate);
        const float flutterDepthSamples = (0.00004f + wear * 0.00065f) * static_cast<float>(currentSampleRate);

        const float modL = (std::sin(wowPhaseL) + 0.55f * driftL) * wowDepthSamples
                         + std::sin(flutterPhaseL) * flutterDepthSamples;
        const float modR = (std::sin(wowPhaseR) + 0.55f * driftR) * wowDepthSamples
                         + std::sin(flutterPhaseR) * flutterDepthSamples;

        const float readPosL = static_cast<float>(writeIndex) - std::clamp(dSamplesL + modL, 32.0f, static_cast<float>(bufferSize - 8));
        const float readPosR = static_cast<float>(writeIndex) - std::clamp(dSamplesR + modR, 32.0f, static_cast<float>(bufferSize - 8));

        float delayedL = readCubicHermite(delayLineL, readPosL);
        float delayedR = readCubicHermite(delayLineR, readPosR);

        // Progressive tape oxide erosion / micro-dropouts (inspired by The Disintegration Loops)
        if (wear > 0.12f) {
            const float erosionChance = (wear - 0.12f) * (wear - 0.12f) * 0.00018f;
            if (dropoutHoldSamplesL <= 0) {
                if (std::abs(nL) > (1.0f - erosionChance)) {
                    dropoutTargetL = 1.0f - (0.18f + 0.58f * wear) * (0.4f + 0.6f * std::abs(nR));
                    dropoutHoldSamplesL = static_cast<int>((0.015f + 0.065f * std::abs(nL)) * currentSampleRate);
                } else {
                    dropoutTargetL = 1.0f;
                }
            } else {
                --dropoutHoldSamplesL;
            }

            if (dropoutHoldSamplesR <= 0) {
                if (std::abs(nR) > (1.0f - erosionChance)) {
                    dropoutTargetR = 1.0f - (0.18f + 0.58f * wear) * (0.4f + 0.6f * std::abs(nL));
                    dropoutHoldSamplesR = static_cast<int>((0.015f + 0.065f * std::abs(nR)) * currentSampleRate);
                } else {
                    dropoutTargetR = 1.0f;
                }
            } else {
                --dropoutHoldSamplesR;
            }
        } else {
            dropoutTargetL = 1.0f;
            dropoutTargetR = 1.0f;
        }

        dropoutEnvL += dropoutSmooth * (dropoutTargetL - dropoutEnvL);
        dropoutEnvR += dropoutSmooth * (dropoutTargetR - dropoutEnvR);

        delayedL *= dropoutEnvL;
        delayedR *= dropoutEnvR;

        // Progressive high-frequency oxide loss inside the feedback loop
        const float wearDampHz = 15500.0f * std::pow(0.085f, wear * 0.85f);
        const float wearDampCoeff = cutoffToOnePoleCoeff(wearDampHz, currentSampleRate);

        float procL = toneLpfL.processLowPass(delayedL, toneCoeff);
        float procR = toneLpfR.processLowPass(delayedR, toneCoeff);

        procL = wearDampLpfL.processLowPass(procL, wearDampCoeff);
        procR = wearDampLpfR.processLowPass(procR, wearDampCoeff);

        procL = hpFilterL.processHighPass(procL, hpCoeff);
        procR = hpFilterR.processHighPass(procR, hpCoeff);

        // Magnetic tape saturation & DC blocking
        procL = dcBlockL.processHighPass(saturateTape(procL, wear), dcBlockCoeff);
        procR = dcBlockR.processHighPass(saturateTape(procR, wear), dcBlockCoeff);

        // Subtle analog tape hiss modulated by signal presence & wear
        const float tapeActivity = std::min(1.0f, (std::abs(procL) + std::abs(procR) + std::abs(dryL) + std::abs(dryR)) * 3.5f);
        const float hissGain = wear * wear * 0.0022f * (0.15f + 0.85f * tapeActivity);
        const float hissL = hissFilterL.processLowPass(nL, hissCoeff) * hissGain;
        const float hissR = hissFilterR.processLowPass(nR, hissCoeff) * hissGain;

        const float wetL = procL + hissL;
        const float wetR = procR + hissR;

        // Stereo routing into delay feedback matrix
        float writeL = 0.0f;
        float writeR = 0.0f;
        const float monoIn = 0.5f * (dryL + dryR) * inFeed;

        if (params.stereoMode == 0) {
            // Mono tape loop
            const float monoFb = 0.5f * (wetL + wetR) * fb;
            writeL = monoIn + monoFb;
            writeR = writeL;
        } else if (params.stereoMode == 1) {
            // Ping-Pong stereo cross-feedback
            writeL = monoIn + wetR * fb;
            writeR = wetL * fb;
        } else {
            // Tape Dual (wide stereo with subtle magnetic crosstalk)
            const float cross = 0.08f * wear;
            writeL = dryL * inFeed + ((1.0f - cross) * wetL + cross * wetR) * fb;
            writeR = dryR * inFeed + ((1.0f - cross) * wetR + cross * wetL) * fb;
        }

        // Soft protective limiter before tape write head so >100% feedback self-oscillates warmly
        delayLineL[static_cast<size_t>(writeIndex)] = std::tanh(writeL * 0.92f) / 0.92f;
        delayLineR[static_cast<size_t>(writeIndex)] = std::tanh(writeR * 0.92f) / 0.92f;

        writeIndex = (writeIndex + 1) % bufferSize;

        // Equal-power / smooth dry-wet blend (bypass respects Trails)
        const float effectiveWetMix = mix * wetOutGate;
        const float dryGain = (params.bypassed && params.trailsEnabled)
            ? 1.0f
            : std::cos(effectiveWetMix * 1.57079632679f);
        const float wetGain = std::sin(effectiveWetMix * 1.57079632679f);

        const float outL = dryL * dryGain + wetL * wetGain;
        const float outR = dryR * dryGain + wetR * wetGain;

        leftPtr[i] = outL;
        if (rightPtr != nullptr)
            rightPtr[i] = outR;

        // Accumulate metering
        blockInSq += 0.5f * (dryL * dryL + dryR * dryR);
        blockWetSq += 0.5f * (wetL * wetL + wetR * wetR);
        blockErosionSum += 1.0f - 0.5f * (dropoutEnvL + dropoutEnvR);

        loopPhaseAccum += 1.0f / std::max(64.0f, dSamplesL);
        if (loopPhaseAccum >= 1.0f)
            loopPhaseAccum -= 1.0f;
    }

    const float invN = 1.0f / static_cast<float>(numSamples);
    meterInput.store(std::sqrt(blockInSq * invN), std::memory_order_relaxed);
    meterWet.store(std::sqrt(blockWetSq * invN), std::memory_order_relaxed);
    meterErosion.store(std::clamp(blockErosionSum * invN * 2.5f, 0.0f, 1.0f), std::memory_order_relaxed);
    meterLoopPhase.store(loopPhaseAccum, std::memory_order_relaxed);
}

TapeMeterTelemetry TapeDecayDelay::getTelemetry() const noexcept {
    TapeMeterTelemetry t;
    t.inputLevel = meterInput.load(std::memory_order_relaxed);
    t.wetLevel = meterWet.load(std::memory_order_relaxed);
    t.erosionLevel = meterErosion.load(std::memory_order_relaxed);
    t.loopPhase = meterLoopPhase.load(std::memory_order_relaxed);
    return t;
}

} // namespace mst
