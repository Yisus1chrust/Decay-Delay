#include "PluginProcessor.h"
#include "PluginEditor.h"

namespace {
const juce::StringArray kAllParamIds {
    DecayDelayAudioProcessor::kParamDelayTime,
    DecayDelayAudioProcessor::kParamSyncEnabled,
    DecayDelayAudioProcessor::kParamSyncDiv,
    DecayDelayAudioProcessor::kParamFeedback,
    DecayDelayAudioProcessor::kParamWear,
    DecayDelayAudioProcessor::kParamTone,
    DecayDelayAudioProcessor::kParamHighPass,
    DecayDelayAudioProcessor::kParamMix,
    DecayDelayAudioProcessor::kParamStereoMode,
    DecayDelayAudioProcessor::kParamTrails,
    DecayDelayAudioProcessor::kParamFreeze,
    DecayDelayAudioProcessor::kParamBypass
};
} // namespace

DecayDelayAudioProcessor::DecayDelayAudioProcessor()
    : AudioProcessor(BusesProperties()
                         .withInput("Input", juce::AudioChannelSet::stereo(), true)
                         .withOutput("Output", juce::AudioChannelSet::stereo(), true)),
      apvts(*this, nullptr, "DECAY_DELAY_STATE", createParameterLayout()) {
    delayTimeParam   = apvts.getRawParameterValue(kParamDelayTime);
    syncEnabledParam = apvts.getRawParameterValue(kParamSyncEnabled);
    syncDivParam     = apvts.getRawParameterValue(kParamSyncDiv);
    feedbackParam    = apvts.getRawParameterValue(kParamFeedback);
    wearParam        = apvts.getRawParameterValue(kParamWear);
    toneParam        = apvts.getRawParameterValue(kParamTone);
    highPassParam    = apvts.getRawParameterValue(kParamHighPass);
    mixParam         = apvts.getRawParameterValue(kParamMix);
    stereoModeParam  = apvts.getRawParameterValue(kParamStereoMode);
    trailsParam      = apvts.getRawParameterValue(kParamTrails);
    freezeParam      = apvts.getRawParameterValue(kParamFreeze);
    bypassParam      = apvts.getRawParameterValue(kParamBypass);

    {
        const juce::ScopedLock sl(uiStateLock);
        uiStateTree.setProperty("presetName", "DLP 1.1 Erosion", nullptr);
        uiStateTree.setProperty("isPresetDirty", false, nullptr);
    }

    for (const auto& paramId : kAllParamIds)
        apvts.addParameterListener(paramId, this);
}

DecayDelayAudioProcessor::~DecayDelayAudioProcessor() {
    for (const auto& paramId : kAllParamIds)
        apvts.removeParameterListener(paramId, this);
}

juce::AudioProcessorValueTreeState::ParameterLayout DecayDelayAudioProcessor::createParameterLayout() {
    std::vector<std::unique_ptr<juce::RangedAudioParameter>> params;

    params.push_back(std::make_unique<juce::AudioParameterFloat>(
        juce::ParameterID(kParamDelayTime, 1),
        "Delay Time",
        juce::NormalisableRange<float>(20.0f, 2000.0f, 0.1f, 0.45f),
        480.0f,
        juce::AudioParameterFloatAttributes().withLabel("ms")
    ));

    params.push_back(std::make_unique<juce::AudioParameterBool>(
        juce::ParameterID(kParamSyncEnabled, 1),
        "Tempo Sync",
        false
    ));

    params.push_back(std::make_unique<juce::AudioParameterChoice>(
        juce::ParameterID(kParamSyncDiv, 1),
        "Sync Division",
        juce::StringArray { "1/16", "1/8", "1/8D", "1/4", "1/4D", "1/2", "1/1", "1/8T", "1/4T" },
        3
    ));

    params.push_back(std::make_unique<juce::AudioParameterFloat>(
        juce::ParameterID(kParamFeedback, 1),
        "Feedback",
        juce::NormalisableRange<float>(0.0f, 110.0f, 0.1f),
        58.0f,
        juce::AudioParameterFloatAttributes().withLabel("%")
    ));

    params.push_back(std::make_unique<juce::AudioParameterFloat>(
        juce::ParameterID(kParamWear, 1),
        "Tape Wear",
        juce::NormalisableRange<float>(0.0f, 100.0f, 0.1f),
        42.0f,
        juce::AudioParameterFloatAttributes().withLabel("%")
    ));

    params.push_back(std::make_unique<juce::AudioParameterFloat>(
        juce::ParameterID(kParamTone, 1),
        "Tone",
        juce::NormalisableRange<float>(600.0f, 16000.0f, 1.0f, 0.35f),
        6400.0f,
        juce::AudioParameterFloatAttributes().withLabel("Hz")
    ));

    params.push_back(std::make_unique<juce::AudioParameterFloat>(
        juce::ParameterID(kParamHighPass, 1),
        "High Pass",
        juce::NormalisableRange<float>(30.0f, 800.0f, 1.0f, 0.4f),
        95.0f,
        juce::AudioParameterFloatAttributes().withLabel("Hz")
    ));

    params.push_back(std::make_unique<juce::AudioParameterFloat>(
        juce::ParameterID(kParamMix, 1),
        "Mix",
        juce::NormalisableRange<float>(0.0f, 100.0f, 0.1f),
        46.0f,
        juce::AudioParameterFloatAttributes().withLabel("%")
    ));

    params.push_back(std::make_unique<juce::AudioParameterChoice>(
        juce::ParameterID(kParamStereoMode, 1),
        "Stereo Mode",
        juce::StringArray { "Mono", "Ping-Pong", "Tape Dual" },
        2
    ));

    params.push_back(std::make_unique<juce::AudioParameterBool>(
        juce::ParameterID(kParamTrails, 1),
        "Trails",
        true
    ));

    params.push_back(std::make_unique<juce::AudioParameterBool>(
        juce::ParameterID(kParamFreeze, 1),
        "Loop Freeze",
        false
    ));

    params.push_back(std::make_unique<juce::AudioParameterBool>(
        juce::ParameterID(kParamBypass, 1),
        "Bypass",
        false
    ));

    return { params.begin(), params.end() };
}

void DecayDelayAudioProcessor::prepareToPlay(double sampleRate, int samplesPerBlock) {
    dspEngine.prepare(sampleRate, samplesPerBlock);
}

void DecayDelayAudioProcessor::releaseResources() {
    dspEngine.reset();
}

#ifndef JucePlugin_PreferredChannelConfigurations
bool DecayDelayAudioProcessor::isBusesLayoutSupported(const BusesLayout& layouts) const {
    const auto mainOut = layouts.getMainOutputChannelSet();
    const auto mainIn = layouts.getMainInputChannelSet();
    if (mainOut != juce::AudioChannelSet::mono() && mainOut != juce::AudioChannelSet::stereo())
        return false;
    if (mainIn != juce::AudioChannelSet::mono() && mainIn != juce::AudioChannelSet::stereo())
        return false;
    // Allow mono->mono, stereo->stereo, and mono->stereo (mono guitar track to stereo delay)
    if (mainIn == juce::AudioChannelSet::stereo() && mainOut == juce::AudioChannelSet::mono())
        return false;
    return true;
}
#endif

void DecayDelayAudioProcessor::processBlock(juce::AudioBuffer<float>& buffer, juce::MidiBuffer& midiMessages) {
    juce::ignoreUnused(midiMessages);
    juce::ScopedNoDenormals noDenormals;

    const auto totalNumInputChannels = getTotalNumInputChannels();
    const auto totalNumOutputChannels = getTotalNumOutputChannels();

    // If inserted as mono-in / stereo-out on a mono DAW track, mirror L -> R cleanly
    if (totalNumInputChannels == 1 && totalNumOutputChannels >= 2) {
        buffer.copyFrom(1, 0, buffer, 0, 0, buffer.getNumSamples());
        for (int ch = 2; ch < totalNumOutputChannels; ++ch)
            buffer.clear(ch, 0, buffer.getNumSamples());
    } else {
        for (int ch = totalNumInputChannels; ch < totalNumOutputChannels; ++ch)
            buffer.clear(ch, 0, buffer.getNumSamples());
    }

    double bpm = lastHostBpm.load(std::memory_order_relaxed);
    if (auto* playHead = getPlayHead()) {
        if (const auto pos = playHead->getPosition()) {
            if (const auto hostBpm = pos->getBpm()) {
                if (*hostBpm >= 30.0 && *hostBpm <= 300.0) {
                    bpm = *hostBpm;
                    lastHostBpm.store(bpm, std::memory_order_relaxed);
                }
            }
        }
    }

    mst::TapeDelayParams p;
    p.delayTimeMs       = delayTimeParam->load(std::memory_order_relaxed);
    p.syncEnabled       = syncEnabledParam->load(std::memory_order_relaxed) >= 0.5f;
    p.syncDivisionIndex = static_cast<int>(std::lround(syncDivParam->load(std::memory_order_relaxed)));
    p.feedbackPercent   = feedbackParam->load(std::memory_order_relaxed);
    p.wearPercent       = wearParam->load(std::memory_order_relaxed);
    p.toneCutoffHz      = toneParam->load(std::memory_order_relaxed);
    p.highPassHz        = highPassParam->load(std::memory_order_relaxed);
    p.mixPercent        = mixParam->load(std::memory_order_relaxed);
    p.stereoMode        = static_cast<int>(std::lround(stereoModeParam->load(std::memory_order_relaxed)));
    p.trailsEnabled     = trailsParam->load(std::memory_order_relaxed) >= 0.5f;
    p.freezeEnabled     = freezeParam->load(std::memory_order_relaxed) >= 0.5f;
    p.bypassed          = bypassParam->load(std::memory_order_relaxed) >= 0.5f;
    p.hostBpm           = getEffectiveBpm();

    dspEngine.process(buffer, p);
}

void DecayDelayAudioProcessor::parameterChanged(const juce::String&, float) {
    if (!isApplyingPreset.load(std::memory_order_acquire)) {
        const juce::ScopedLock sl(uiStateLock);
        uiStateTree.setProperty("isPresetDirty", true, nullptr);
    }
    stateRevision.fetch_add(1, std::memory_order_release);
}

void DecayDelayAudioProcessor::getStateInformation(juce::MemoryBlock& destData) {
    auto state = apvts.copyState();

    // Remove any stale UIState child before attaching fresh UI metadata
    auto existingUi = state.getChildWithName("UIState");
    if (existingUi.isValid())
        state.removeChild(existingUi, nullptr);

    {
        const juce::ScopedLock sl(uiStateLock);
        state.addChild(uiStateTree.createCopy(), -1, nullptr);
    }

    if (auto xml = state.createXml())
        copyXmlToBinary(*xml, destData);
}

void DecayDelayAudioProcessor::setStateInformation(const void* data, int sizeInBytes) {
    if (data == nullptr || sizeInBytes <= 0)
        return;

    if (auto xml = getXmlFromBinary(data, sizeInBytes)) {
        if (xml->hasTagName(apvts.state.getType())) {
            auto restored = juce::ValueTree::fromXml(*xml);
            if (restored.isValid()) {
                isApplyingPreset.store(true, std::memory_order_release);
                auto restoredUi = restored.getChildWithName("UIState");
                if (restoredUi.isValid()) {
                    const juce::ScopedLock sl(uiStateLock);
                    uiStateTree = restoredUi.createCopy();
                    const double savedManualBpm = static_cast<double>(uiStateTree.getProperty("manualBpm", 0.0));
                    manualBpm.store((savedManualBpm >= 30.0 && savedManualBpm <= 300.0) ? savedManualBpm : 0.0,
                                    std::memory_order_relaxed);
                    restored.removeChild(restoredUi, nullptr);
                }
                apvts.replaceState(restored);
                isApplyingPreset.store(false, std::memory_order_release);
                stateRevision.fetch_add(1, std::memory_order_release);
            }
        }
    }
}

juce::var DecayDelayAudioProcessor::getCurrentParamsVar() const {
    auto* paramsObj = new juce::DynamicObject();
    paramsObj->setProperty(kParamDelayTime,   static_cast<double>(delayTimeParam->load(std::memory_order_relaxed)));
    paramsObj->setProperty(kParamSyncEnabled, syncEnabledParam->load(std::memory_order_relaxed) >= 0.5f);
    paramsObj->setProperty(kParamSyncDiv,     static_cast<int>(std::lround(syncDivParam->load(std::memory_order_relaxed))));
    paramsObj->setProperty(kParamFeedback,    static_cast<double>(feedbackParam->load(std::memory_order_relaxed)));
    paramsObj->setProperty(kParamWear,        static_cast<double>(wearParam->load(std::memory_order_relaxed)));
    paramsObj->setProperty(kParamTone,        static_cast<double>(toneParam->load(std::memory_order_relaxed)));
    paramsObj->setProperty(kParamHighPass,    static_cast<double>(highPassParam->load(std::memory_order_relaxed)));
    paramsObj->setProperty(kParamMix,         static_cast<double>(mixParam->load(std::memory_order_relaxed)));
    paramsObj->setProperty(kParamStereoMode,  static_cast<int>(std::lround(stereoModeParam->load(std::memory_order_relaxed))));
    paramsObj->setProperty(kParamTrails,      trailsParam->load(std::memory_order_relaxed) >= 0.5f);
    paramsObj->setProperty(kParamFreeze,      freezeParam->load(std::memory_order_relaxed) >= 0.5f);
    paramsObj->setProperty(kParamBypass,      bypassParam->load(std::memory_order_relaxed) >= 0.5f);
    return juce::var(paramsObj);
}

juce::var DecayDelayAudioProcessor::getSerializedStateVar(bool includeUserPresets) const {
    auto* root = new juce::DynamicObject();

    auto* uiObj = new juce::DynamicObject();
    {
        const juce::ScopedLock sl(uiStateLock);
        for (int i = 0; i < uiStateTree.getNumProperties(); ++i) {
            const auto name = uiStateTree.getPropertyName(i);
            uiObj->setProperty(name, uiStateTree.getProperty(name));
        }
    }

    root->setProperty("params", getCurrentParamsVar());
    root->setProperty("ui", juce::var(uiObj));
    root->setProperty("hostBpm", getEffectiveBpm());
    root->setProperty("revision", static_cast<int64_t>(stateRevision.load(std::memory_order_acquire)));

    if (includeUserPresets)
        root->setProperty("userPresets", listUserPresetsVar());

    return juce::var(root);
}

void DecayDelayAudioProcessor::setParameterFromUI(const juce::String& paramId, float plainValue) {
    if (auto* param = apvts.getParameter(paramId)) {
        const float normalized = param->convertTo0to1(plainValue);
        param->setValueNotifyingHost(std::clamp(normalized, 0.0f, 1.0f));
    }
}

void DecayDelayAudioProcessor::beginParameterGestureFromUI(const juce::String& paramId) {
    if (auto* param = apvts.getParameter(paramId))
        param->beginChangeGesture();
}

void DecayDelayAudioProcessor::endParameterGestureFromUI(const juce::String& paramId) {
    if (auto* param = apvts.getParameter(paramId))
        param->endChangeGesture();
}

void DecayDelayAudioProcessor::setUiStateProperty(const juce::String& key, const juce::var& value) {
    {
        const juce::ScopedLock sl(uiStateLock);
        uiStateTree.setProperty(juce::Identifier(key), value, nullptr);
    }
    stateRevision.fetch_add(1, std::memory_order_release);
}

void DecayDelayAudioProcessor::applyParamsVarToAPVTS(const juce::var& paramsObj) {
    if (auto* obj = paramsObj.getDynamicObject()) {
        isApplyingPreset.store(true, std::memory_order_release);
        for (const auto& kv : obj->getProperties()) {
            const auto key = kv.name.toString();
            const auto& val = kv.value;
            if (auto* param = apvts.getParameter(key)) {
                float plain = 0.0f;
                if (val.isBool())
                    plain = static_cast<bool>(val) ? 1.0f : 0.0f;
                else
                    plain = static_cast<float>(val);

                param->beginChangeGesture();
                param->setValueNotifyingHost(std::clamp(param->convertTo0to1(plain), 0.0f, 1.0f));
                param->endChangeGesture();
            }
        }
        isApplyingPreset.store(false, std::memory_order_release);
    }
}

void DecayDelayAudioProcessor::applyPresetFromUI(const juce::String& presetName, const juce::var& paramsObj) {
    applyParamsVarToAPVTS(paramsObj);
    {
        const juce::ScopedLock sl(uiStateLock);
        uiStateTree.setProperty("presetName", presetName, nullptr);
        uiStateTree.setProperty("isPresetDirty", false, nullptr);
    }
    stateRevision.fetch_add(1, std::memory_order_release);
}

juce::var DecayDelayAudioProcessor::listUserPresetsVar() const {
    return juce::var(presetManager.listUserPresets());
}

juce::var DecayDelayAudioProcessor::saveUserPresetFromUI(const juce::String& presetName) {
    auto* resp = new juce::DynamicObject();
    juce::String errorMessage;
    const auto trimmed = presetName.trim();

    if (!presetManager.saveUserPreset(trimmed, getCurrentParamsVar(), errorMessage)) {
        resp->setProperty("ok", false);
        resp->setProperty("error", errorMessage);
        return juce::var(resp);
    }

    {
        const juce::ScopedLock sl(uiStateLock);
        uiStateTree.setProperty("presetName", trimmed, nullptr);
        uiStateTree.setProperty("isPresetDirty", false, nullptr);
    }
    stateRevision.fetch_add(1, std::memory_order_release);

    resp->setProperty("ok", true);
    resp->setProperty("state", getSerializedStateVar(true));
    return juce::var(resp);
}

juce::var DecayDelayAudioProcessor::loadUserPresetFromUI(const juce::String& presetName) {
    auto* resp = new juce::DynamicObject();
    const auto trimmed = presetName.trim();
    const auto loadedParams = presetManager.loadUserPresetParams(trimmed);

    if (!loadedParams.has_value()) {
        resp->setProperty("ok", false);
        resp->setProperty("error", "User preset could not be loaded from disk.");
        return juce::var(resp);
    }

    applyParamsVarToAPVTS(*loadedParams);
    {
        const juce::ScopedLock sl(uiStateLock);
        uiStateTree.setProperty("presetName", trimmed, nullptr);
        uiStateTree.setProperty("isPresetDirty", false, nullptr);
    }
    stateRevision.fetch_add(1, std::memory_order_release);

    resp->setProperty("ok", true);
    resp->setProperty("state", getSerializedStateVar(true));
    return juce::var(resp);
}

juce::var DecayDelayAudioProcessor::deleteUserPresetFromUI(const juce::String& presetName) {
    auto* resp = new juce::DynamicObject();
    juce::String errorMessage;
    const auto trimmed = presetName.trim();

    if (!presetManager.deleteUserPreset(trimmed, errorMessage)) {
        resp->setProperty("ok", false);
        resp->setProperty("error", errorMessage);
        return juce::var(resp);
    }

    {
        const juce::ScopedLock sl(uiStateLock);
        const auto currentActive = uiStateTree.getProperty("presetName").toString().trim();
        if (currentActive.equalsIgnoreCase(trimmed)) {
            uiStateTree.setProperty("presetName", "Custom", nullptr);
            uiStateTree.setProperty("isPresetDirty", true, nullptr);
        }
    }
    stateRevision.fetch_add(1, std::memory_order_release);

    resp->setProperty("ok", true);
    resp->setProperty("state", getSerializedStateVar(true));
    return juce::var(resp);
}

void DecayDelayAudioProcessor::setManualBpmFromUI(double bpm) {
    const double clamped = (bpm >= 30.0 && bpm <= 300.0) ? bpm : 0.0;
    manualBpm.store(clamped, std::memory_order_relaxed);
    {
        const juce::ScopedLock sl(uiStateLock);
        uiStateTree.setProperty("manualBpm", clamped, nullptr);
    }
    stateRevision.fetch_add(1, std::memory_order_release);
}

juce::AudioProcessorEditor* DecayDelayAudioProcessor::createEditor() {
    return new DecayDelayAudioProcessorEditor(*this);
}

juce::AudioProcessor* JUCE_CALLTYPE createPluginFilter() {
    return new DecayDelayAudioProcessor();
}
