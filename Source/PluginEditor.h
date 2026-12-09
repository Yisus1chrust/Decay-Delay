#pragma once

#include <juce_gui_extra/juce_gui_extra.h>
#include "PluginProcessor.h"
#include <memory>

class DecayDelayAudioProcessorEditor : public juce::AudioProcessorEditor,
                                       private juce::Timer {
public:
    explicit DecayDelayAudioProcessorEditor(DecayDelayAudioProcessor& processor);
    ~DecayDelayAudioProcessorEditor() override;

    void paint(juce::Graphics& g) override;
    void resized() override;

private:
    void timerCallback() override;
    std::optional<juce::WebBrowserComponent::Resource> handleResourceRequest(const juce::String& url);

    DecayDelayAudioProcessor& audioProcessor;
    std::unique_ptr<juce::WebBrowserComponent> webView;
    std::unique_ptr<juce::ZipFile> embeddedWebAssets;

    uint64_t lastSyncedRevision = 0;

    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR(DecayDelayAudioProcessorEditor)
};
