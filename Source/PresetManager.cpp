#include "PresetManager.h"
#include <algorithm>

namespace mst {

PresetManager::PresetManager() {
    ensurePresetsDirectoryExists();
}

juce::File PresetManager::getPresetsDirectory() const {
#if JUCE_MAC
    return juce::File::getSpecialLocation(juce::File::userHomeDirectory)
        .getChildFile("Library")
        .getChildFile("Audio")
        .getChildFile("Presets")
        .getChildFile(kCompanyFolderName)
        .getChildFile(kPluginFolderName);
#elif JUCE_WINDOWS
    return juce::File::getSpecialLocation(juce::File::userApplicationDataDirectory)
        .getChildFile(kCompanyFolderName)
        .getChildFile(kPluginFolderName)
        .getChildFile("Presets");
#else
    return juce::File::getSpecialLocation(juce::File::userApplicationDataDirectory)
        .getChildFile(kCompanyFolderName)
        .getChildFile(kPluginFolderName)
        .getChildFile("Presets");
#endif
}

void PresetManager::ensurePresetsDirectoryExists() const {
    const auto dir = getPresetsDirectory();
    if (!dir.isDirectory())
        dir.createDirectory();
}

juce::String PresetManager::sanitizeFileStem(const juce::String& rawName) {
    juce::String stem;
    for (int i = 0; i < rawName.length(); ++i) {
        const auto ch = rawName[i];
        const bool isSafe = juce::CharacterFunctions::isLetterOrDigit(ch)
                         || ch == ' ' || ch == '-' || ch == '_' || ch == '.';
        stem += isSafe ? ch : '_';
    }
    stem = stem.trim();
    while (stem.endsWithChar('.'))
        stem = stem.dropLastCharacters(1).trim();

    if (stem.isEmpty())
        stem = "Untitled_Preset";

    // Limit stem length for cross-platform filesystem safety
    if (stem.length() > 80)
        stem = stem.substring(0, 80).trim();

    return stem;
}

std::optional<juce::var> PresetManager::parsePresetFile(const juce::File& file) {
    if (!file.existsAsFile())
        return std::nullopt;

    const auto text = file.loadFileAsString();
    if (text.isEmpty())
        return std::nullopt;

    const auto parsed = juce::JSON::parse(text);
    if (auto* obj = parsed.getDynamicObject()) {
        const auto name = obj->getProperty("name").toString().trim();
        const auto params = obj->getProperty("params");
        if (name.isNotEmpty() && params.isObject())
            return parsed;
    }
    return std::nullopt;
}

juce::File PresetManager::findExistingFileForName(const juce::String& presetName) const {
    const auto trimmed = presetName.trim();
    if (trimmed.isEmpty())
        return {};

    const auto dir = getPresetsDirectory();
    if (!dir.isDirectory())
        return {};

    const auto files = dir.findChildFiles(
        juce::File::findFiles,
        false,
        juce::String("*") + kPresetFileExtension
    );

    for (const auto& f : files) {
        if (const auto parsed = parsePresetFile(f)) {
            const auto storedName = parsed->getProperty("name", {}).toString().trim();
            if (storedName.equalsIgnoreCase(trimmed))
                return f;
        }
    }

    return {};
}

juce::Array<juce::var> PresetManager::listUserPresets() const {
    const juce::ScopedLock sl(diskLock);
    ensurePresetsDirectoryExists();

    const auto dir = getPresetsDirectory();
    const auto files = dir.findChildFiles(
        juce::File::findFiles,
        false,
        juce::String("*") + kPresetFileExtension
    );

    struct Entry {
        juce::String name;
        juce::var record;
    };
    std::vector<Entry> entries;
    entries.reserve(static_cast<size_t>(files.size()));

    for (const auto& file : files) {
        if (const auto parsed = parsePresetFile(file)) {
            const auto name = parsed->getProperty("name", {}).toString().trim();
            const auto params = parsed->getProperty("params", {});

            auto* obj = new juce::DynamicObject();
            obj->setProperty("name", name);
            obj->setProperty("params", params);
            entries.push_back({ name, juce::var(obj) });
        }
    }

    std::sort(entries.begin(), entries.end(), [](const Entry& a, const Entry& b) {
        return a.name.compareIgnoreCase(b.name) < 0;
    });

    juce::Array<juce::var> result;
    for (const auto& e : entries)
        result.add(e.record);
    return result;
}

bool PresetManager::userPresetExists(const juce::String& presetName) const {
    const juce::ScopedLock sl(diskLock);
    return findExistingFileForName(presetName).existsAsFile();
}

std::optional<juce::var> PresetManager::loadUserPresetParams(const juce::String& presetName) const {
    const juce::ScopedLock sl(diskLock);
    const auto file = findExistingFileForName(presetName);
    if (const auto parsed = parsePresetFile(file))
        return parsed->getProperty("params", {});
    return std::nullopt;
}

bool PresetManager::saveUserPreset(const juce::String& presetName,
                                   const juce::var& paramsObj,
                                   juce::String& errorMessage) const {
    const juce::ScopedLock sl(diskLock);
    const auto trimmed = presetName.trim();
    if (trimmed.isEmpty()) {
        errorMessage = "Preset name cannot be empty.";
        return false;
    }

    if (!paramsObj.isObject()) {
        errorMessage = "Invalid preset parameter data.";
        return false;
    }

    ensurePresetsDirectoryExists();
    const auto dir = getPresetsDirectory();
    if (!dir.isDirectory()) {
        errorMessage = "Could not create user presets directory.";
        return false;
    }

    // Overwrite existing file if a preset with the same name (case-insensitive) exists
    juce::File targetFile = findExistingFileForName(trimmed);
    if (!targetFile.existsAsFile()) {
        const auto baseStem = sanitizeFileStem(trimmed);
        targetFile = dir.getChildFile(baseStem + kPresetFileExtension);

        // Avoid filename collision if two distinct names sanitize to the same stem
        int suffix = 2;
        while (targetFile.existsAsFile()) {
            if (const auto parsed = parsePresetFile(targetFile)) {
                if (parsed->getProperty("name", {}).toString().trim().equalsIgnoreCase(trimmed))
                    break;
            }
            targetFile = dir.getChildFile(baseStem + "_" + juce::String(suffix++) + kPresetFileExtension);
        }
    }

    auto* doc = new juce::DynamicObject();
    doc->setProperty("name", trimmed);
    doc->setProperty("plugin", kPluginFolderName);
    doc->setProperty("vendor", kCompanyFolderName);
    doc->setProperty("version", 1);
    doc->setProperty("params", paramsObj);

    const auto jsonText = juce::JSON::toString(juce::var(doc), true);
    if (!targetFile.replaceWithText(jsonText, false, false, "\n")) {
        errorMessage = "Failed to write preset file to disk.";
        return false;
    }

    return true;
}

bool PresetManager::deleteUserPreset(const juce::String& presetName,
                                     juce::String& errorMessage) const {
    const juce::ScopedLock sl(diskLock);
    const auto file = findExistingFileForName(presetName);
    if (!file.existsAsFile()) {
        errorMessage = "Preset not found on disk.";
        return false;
    }

    if (!file.deleteFile()) {
        errorMessage = "Failed to delete preset file from disk.";
        return false;
    }

    return true;
}

} // namespace mst
