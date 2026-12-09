#pragma once

#include <juce_core/juce_core.h>
#include <optional>

namespace mst {

/**
 * Cross-platform disk-backed User Preset Manager for Decay Delay.
 * Stores user presets as clean JSON files in OS-standard user preset folders:
 *  - macOS:   ~/Library/Audio/Presets/Modular Sound Technologies/Decay Delay/
 *  - Windows: %APPDATA%/Modular Sound Technologies/Decay Delay/Presets/
 *  - Linux:   ~/.local/share/Modular Sound Technologies/Decay Delay/Presets/
 */
class PresetManager {
public:
    static constexpr const char* kPresetFileExtension = ".ddpreset.json";
    static constexpr const char* kCompanyFolderName   = "Modular Sound Technologies";
    static constexpr const char* kPluginFolderName    = "Decay Delay";

    PresetManager();

    juce::File getPresetsDirectory() const;
    void ensurePresetsDirectoryExists() const;

    /** Rescans disk and returns a sorted JSON array of user preset objects: { name, params }. */
    juce::Array<juce::var> listUserPresets() const;

    /** Case-insensitive check whether a user preset with this display name already exists on disk. */
    bool userPresetExists(const juce::String& presetName) const;

    /** Loads the saved params object for a user preset by display name. */
    std::optional<juce::var> loadUserPresetParams(const juce::String& presetName) const;

    /** Saves (or overwrites) a user preset JSON file on disk. */
    bool saveUserPreset(const juce::String& presetName,
                        const juce::var& paramsObj,
                        juce::String& errorMessage) const;

    /** Permanently deletes a user preset JSON file from disk. */
    bool deleteUserPreset(const juce::String& presetName,
                          juce::String& errorMessage) const;

private:
    static juce::String sanitizeFileStem(const juce::String& rawName);
    juce::File findExistingFileForName(const juce::String& presetName) const;
    static std::optional<juce::var> parsePresetFile(const juce::File& file);

    mutable juce::CriticalSection diskLock;
};

} // namespace mst
