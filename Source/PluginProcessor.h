#pragma once

#include <juce_audio_processors/juce_audio_processors.h>
#include "dsp/TapeDecayDelay.h"
#include "PresetManager.h"
#include <atomic>

class DecayDelayAudioProcessor : public juce::AudioProcessor,
                                 public juce::AudioProcessorValueTreeState::Listener {
public:
    DecayDelayAudioProcessor();
    ~DecayDelayAudioProcessor() override;

    void prepareToPlay(double sampleRate, int samplesPerBlock) override;
    void releaseResources() override;

#ifndef JucePlugin_PreferredChannelConfigurations
    bool isBusesLayoutSupported(const BusesLayout& layouts) const override;
#endif

    void processBlock(juce::AudioBuffer<float>&, juce::MidiBuffer&) override;

    juce::AudioProcessorEditor* createEditor() override;
    bool hasEditor() const override { return true; }

    const juce::String getName() const override { return JucePlugin_Name; }

    bool acceptsMidi() const override { return false; }
    bool producesMidi() const override { return false; }
    bool isMidiEffect() const override { return false; }
    double getTailLengthSeconds() const override { return 4.5; }

    int getNumPrograms() override { return 1; }
    int getCurrentProgram() override { return 0; }
    void setCurrentProgram(int) override {}
    const juce::String getProgramName(int) override { return {}; }
    void changeProgramName(int, const juce::String&) override {}

    // CRITICAL: Persistent DAW state serialization & recall
    void getStateInformation(juce::MemoryBlock& destData) override;
    void setStateInformation(const void* data, int sizeInBytes) override;

    // APVTS Listener
    void parameterChanged(const juce::String& parameterID, float newValue) override;

    // UI <-> Processor Bridge Helpers
    juce::AudioProcessorValueTreeState& getAPVTS() noexcept { return apvts; }
    juce::var getCurrentParamsVar() const;
    juce::var getSerializedStateVar(bool includeUserPresets = false) const;
    void setParameterFromUI(const juce::String& paramId, float plainValue);
    void beginParameterGestureFromUI(const juce::String& paramId);
    void endParameterGestureFromUI(const juce::String& paramId);
    void setUiStateProperty(const juce::String& key, const juce::var& value);
    void applyPresetFromUI(const juce::String& presetName, const juce::var& paramsObj);

    // Disk-backed User Preset Manager bridge methods
    juce::var listUserPresetsVar() const;
    juce::var saveUserPresetFromUI(const juce::String& presetName);
    juce::var loadUserPresetFromUI(const juce::String& presetName);
    juce::var deleteUserPresetFromUI(const juce::String& presetName);
    void setManualBpmFromUI(double bpm);

    // Whole user-preset library bridge (callNative('loadPresets') / callNative('savePresets')).
    // Persisted in plugin state AND mirrored to a JSON file so presets survive across sessions.
    juce::var loadUserPresetLibraryForUI() const;
    bool saveUserPresetLibraryFromUI(const juce::var& library);

    // Persisted editor size (read by the editor BEFORE setResizeLimits)
    juce::Point<int> getSavedEditorSize() const;
    void setSavedEditorSize(int width, int height);

    uint64_t getStateRevision() const noexcept { return stateRevision.load(std::memory_order_acquire); }
    double getLastKnownBpm() const noexcept { return lastHostBpm.load(std::memory_order_relaxed); }
    double getEffectiveBpm() const noexcept {
        const double custom = manualBpm.load(std::memory_order_relaxed);
        return (custom >= 30.0 && custom <= 300.0) ? custom : lastHostBpm.load(std::memory_order_relaxed);
    }
    mst::TapeMeterTelemetry getTelemetry() const noexcept { return dspEngine.getTelemetry(); }

    static juce::AudioProcessorValueTreeState::ParameterLayout createParameterLayout();

    // Canonical parameter IDs shared with React WebView UI
    static constexpr const char* kParamDelayTime   = "delayTime";
    static constexpr const char* kParamSyncEnabled = "syncEnabled";
    static constexpr const char* kParamSyncDiv     = "syncDivision";
    static constexpr const char* kParamFeedback    = "feedback";
    static constexpr const char* kParamWear        = "wear";
    static constexpr const char* kParamTone        = "tone";
    static constexpr const char* kParamHighPass    = "highPass";
    static constexpr const char* kParamMix         = "mix";
    static constexpr const char* kParamStereoMode  = "stereoMode";
    static constexpr const char* kParamTrails      = "trails";
    static constexpr const char* kParamFreeze      = "freeze";
    static constexpr const char* kParamBypass      = "bypass";
    static constexpr const char* kParamWowRate     = "wowRate";
    static constexpr const char* kParamWowDepth    = "wowDepth";
    static constexpr const char* kParamTapeSat     = "tapeSat";

private:
    void applyParamsVarToAPVTS(const juce::var& paramsObj);

    juce::AudioProcessorValueTreeState apvts;
    mst::TapeDecayDelay dspEngine;
    mst::PresetManager presetManager;

    // Persistent UI metadata stored inside the APVTS ValueTree so DAWs preserve everything
    mutable juce::CriticalSection uiStateLock;
    juce::ValueTree uiStateTree { "UIState" };

    std::atomic<uint64_t> stateRevision { 1 };
    std::atomic<double> lastHostBpm { 120.0 };
    std::atomic<double> manualBpm { 0.0 };
    std::atomic<bool> isApplyingPreset { false };

    // Fast atomic parameter pointers for audio-thread reads
    std::atomic<float>* delayTimeParam   = nullptr;
    std::atomic<float>* syncEnabledParam = nullptr;
    std::atomic<float>* syncDivParam     = nullptr;
    std::atomic<float>* feedbackParam    = nullptr;
    std::atomic<float>* wearParam        = nullptr;
    std::atomic<float>* toneParam        = nullptr;
    std::atomic<float>* highPassParam    = nullptr;
    std::atomic<float>* mixParam         = nullptr;
    std::atomic<float>* stereoModeParam  = nullptr;
    std::atomic<float>* trailsParam      = nullptr;
    std::atomic<float>* freezeParam      = nullptr;
    std::atomic<float>* bypassParam      = nullptr;
    std::atomic<float>* wowRateParam     = nullptr;
    std::atomic<float>* wowDepthParam    = nullptr;
    std::atomic<float>* tapeSatParam     = nullptr;

    static juce::File getUserPresetLibraryFile();

    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR(DecayDelayAudioProcessor)
};
