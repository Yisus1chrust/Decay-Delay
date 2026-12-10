#include "PluginEditor.h"
#include "BinaryData.h"

namespace {

juce::File locateLocalWebUiDirectory()
{
    auto execFile = juce::File::getSpecialLocation(juce::File::currentExecutableFile);
    auto bundleOrExeDir = execFile.getParentDirectory();

    const std::array<juce::File, 4> candidates = {
        bundleOrExeDir.getParentDirectory().getChildFile("Resources").getChildFile("WebUI"),
        bundleOrExeDir.getChildFile("Resources").getChildFile("WebUI"),
        bundleOrExeDir.getParentDirectory().getChildFile("Resources").getChildFile("WebUI"),
        bundleOrExeDir.getChildFile("WebUI")
    };

    for (const auto& dir : candidates)
    {
        if (dir.isDirectory() && dir.getChildFile("index.html").existsAsFile())
            return dir;
    }

    return {};
}

} // namespace

DecayDelayAudioProcessorEditor::DecayDelayAudioProcessorEditor(DecayDelayAudioProcessor& p)
    : AudioProcessorEditor(&p), audioProcessor(p)
{
    localWebUiRoot = locateLocalWebUiDirectory();

    // Always mount embedded zip archive as guaranteed zero-failure fallback
    zipMemoryStream = std::make_unique<juce::MemoryInputStream>(
        BinaryData::web_ui_zip,
        static_cast<size_t>(BinaryData::web_ui_zipSize),
        false);
    embeddedWebAssets = std::make_unique<juce::ZipFile>(zipMemoryStream.get(), false);

    auto options = juce::WebBrowserComponent::Options{}
        .withNativeIntegrationEnabled()
        .withKeepPageLoadedWhenBrowserIsHidden()
        .withResourceProvider(
            [this](const juce::String& url) { return handleResourceRequest(url); }
        )
        .withNativeFunction(
            "requestFullState",
            [this](const juce::Array<juce::var>&, juce::WebBrowserComponent::NativeFunctionCompletion completion) {
                lastSyncedRevision = audioProcessor.getStateRevision();
                completion(audioProcessor.getSerializedStateVar(true));
            }
        )
        .withNativeFunction(
            "setParameter",
            [this](const juce::Array<juce::var>& args, juce::WebBrowserComponent::NativeFunctionCompletion completion) {
                if (args.size() >= 2) {
                    const auto paramId = args[0].toString();
                    const float val = args[1].isBool()
                        ? (static_cast<bool>(args[1]) ? 1.0f : 0.0f)
                        : static_cast<float>(args[1]);
                    audioProcessor.setParameterFromUI(paramId, val);
                }
                completion(true);
            }
        )
        .withNativeFunction(
            "beginGesture",
            [this](const juce::Array<juce::var>& args, juce::WebBrowserComponent::NativeFunctionCompletion completion) {
                if (args.size() >= 1)
                    audioProcessor.beginParameterGestureFromUI(args[0].toString());
                completion(true);
            }
        )
        .withNativeFunction(
            "endGesture",
            [this](const juce::Array<juce::var>& args, juce::WebBrowserComponent::NativeFunctionCompletion completion) {
                if (args.size() >= 1)
                    audioProcessor.endParameterGestureFromUI(args[0].toString());
                completion(true);
            }
        )
        .withNativeFunction(
            "setUiState",
            [this](const juce::Array<juce::var>& args, juce::WebBrowserComponent::NativeFunctionCompletion completion) {
                if (args.size() >= 2)
                    audioProcessor.setUiStateProperty(args[0].toString(), args[1]);
                completion(true);
            }
        )
        .withNativeFunction(
            "applyPreset",
            [this](const juce::Array<juce::var>& args, juce::WebBrowserComponent::NativeFunctionCompletion completion) {
                if (args.size() >= 2)
                    audioProcessor.applyPresetFromUI(args[0].toString(), args[1]);
                lastSyncedRevision = audioProcessor.getStateRevision();
                completion(audioProcessor.getSerializedStateVar(true));
            }
        )
        .withNativeFunction(
            "listUserPresets",
            [this](const juce::Array<juce::var>&, juce::WebBrowserComponent::NativeFunctionCompletion completion) {
                completion(audioProcessor.listUserPresetsVar());
            }
        )
        .withNativeFunction(
            "saveUserPreset",
            [this](const juce::Array<juce::var>& args, juce::WebBrowserComponent::NativeFunctionCompletion completion) {
                const auto name = args.size() >= 1 ? args[0].toString() : juce::String();
                const auto result = audioProcessor.saveUserPresetFromUI(name);
                lastSyncedRevision = audioProcessor.getStateRevision();
                completion(result);
            }
        )
        .withNativeFunction(
            "loadUserPreset",
            [this](const juce::Array<juce::var>& args, juce::WebBrowserComponent::NativeFunctionCompletion completion) {
                const auto name = args.size() >= 1 ? args[0].toString() : juce::String();
                const auto result = audioProcessor.loadUserPresetFromUI(name);
                lastSyncedRevision = audioProcessor.getStateRevision();
                completion(result);
            }
        )
        .withNativeFunction(
            "deleteUserPreset",
            [this](const juce::Array<juce::var>& args, juce::WebBrowserComponent::NativeFunctionCompletion completion) {
                const auto name = args.size() >= 1 ? args[0].toString() : juce::String();
                const auto result = audioProcessor.deleteUserPresetFromUI(name);
                lastSyncedRevision = audioProcessor.getStateRevision();
                completion(result);
            }
        )
        .withNativeFunction(
            "setManualBpm",
            [this](const juce::Array<juce::var>& args, juce::WebBrowserComponent::NativeFunctionCompletion completion) {
                const double bpm = args.size() >= 1 ? static_cast<double>(args[0]) : 0.0;
                audioProcessor.setManualBpmFromUI(bpm);
                lastSyncedRevision = audioProcessor.getStateRevision();
                completion(audioProcessor.getEffectiveBpm());
            }
        );

#if JUCE_WINDOWS
    const auto webViewDataDir = juce::File::getSpecialLocation(juce::File::userApplicationDataDirectory)
        .getChildFile("ModularSoundTechnologies")
        .getChildFile("DecayDelay")
        .getChildFile("WebView2");
    webViewDataDir.createDirectory();

    options = options
        .withBackend(juce::WebBrowserComponent::Options::Backend::webview2)
        .withWinWebView2Options(
            juce::WebBrowserComponent::Options::WinWebView2{}
                .withUserDataFolder(webViewDataDir)
                .withBackgroundColour(juce::Colour(0xFFEBF0F4))
        );
#endif

    webView = std::make_unique<juce::WebBrowserComponent>(options);
    addAndMakeVisible(*webView);

    webView->goToURL(juce::WebBrowserComponent::getResourceProviderRoot());

    setResizable(true, true);
    setResizeLimits(400, 300, 2560, 1600);
    setSize(890, 590);

    startTimerHz(30);
}

DecayDelayAudioProcessorEditor::~DecayDelayAudioProcessorEditor() {
    stopTimer();
    webView.reset();
}

void DecayDelayAudioProcessorEditor::paint(juce::Graphics& g) {
    g.fillAll(juce::Colour(0xFFEBF0F4));
}

void DecayDelayAudioProcessorEditor::resized() {
    if (webView != nullptr)
        webView->setBounds(getLocalBounds());
}

void DecayDelayAudioProcessorEditor::timerCallback() {
    if (webView == nullptr)
        return;

    const auto currentRev = audioProcessor.getStateRevision();
    if (currentRev != lastSyncedRevision) {
        lastSyncedRevision = currentRev;
        webView->emitEventIfBrowserIsVisible("stateSync", audioProcessor.getSerializedStateVar());
    }

    const auto telemetry = audioProcessor.getTelemetry();
    auto* meterObj = new juce::DynamicObject();
    meterObj->setProperty("inputLevel", static_cast<double>(telemetry.inputLevel));
    meterObj->setProperty("wetLevel", static_cast<double>(telemetry.wetLevel));
    meterObj->setProperty("erosionLevel", static_cast<double>(telemetry.erosionLevel));
    meterObj->setProperty("loopPhase", static_cast<double>(telemetry.loopPhase));
    meterObj->setProperty("hostBpm", audioProcessor.getEffectiveBpm());
    webView->emitEventIfBrowserIsVisible("meterUpdate", juce::var(meterObj));
}

juce::String DecayDelayAudioProcessorEditor::getMimeTypeForExtension(const juce::String& path)
{
    const auto ext = path.fromLastOccurrenceOf(".", false, false).toLowerCase();
    if (ext == "html" || ext == "htm") return "text/html; charset=utf-8";
    if (ext == "js"   || ext == "mjs") return "application/javascript; charset=utf-8";
    if (ext == "css")                  return "text/css; charset=utf-8";
    if (ext == "svg")                  return "image/svg+xml";
    if (ext == "png")                  return "image/png";
    if (ext == "jpg"  || ext == "jpeg") return "image/jpeg";
    if (ext == "webp")                 return "image/webp";
    if (ext == "woff2")                return "font/woff2";
    if (ext == "woff")                 return "font/woff";
    if (ext == "json")                 return "application/json; charset=utf-8";
    if (ext == "ico")                  return "image/x-icon";
    return "application/octet-stream";
}

std::optional<juce::WebBrowserComponent::Resource>
DecayDelayAudioProcessorEditor::handleResourceRequest(const juce::String& url)
{
    auto path = url.upToFirstOccurrenceOf("?", false, false)
                   .upToFirstOccurrenceOf("#", false, false)
                   .trimCharactersAtStart("/");

    if (path.isEmpty())
        path = "index.html";

    // Prevent directory traversal
    if (path.contains(".."))
        return std::nullopt;

    const auto mime = getMimeTypeForExtension(path);

    // 1. Prefer copied Resources/WebUI directory if present alongside the plugin binary
    if (localWebUiRoot.isDirectory())
    {
        auto file = localWebUiRoot.getChildFile(path);
        if (file.existsAsFile())
        {
            juce::MemoryBlock mb;
            if (file.loadFileAsData(mb))
            {
                std::vector<std::byte> bytes(mb.getSize());
                std::memcpy(bytes.data(), mb.getData(), mb.getSize());
                return juce::WebBrowserComponent::Resource { std::move(bytes), mime };
            }
        }
    }

    // 2. Fallback to embedded WebUIResources.zip inside BinaryData
    if (embeddedWebAssets != nullptr)
    {
        // Normalize path for archive lookup
        auto normalizedPath = path.replaceCharacter('\\', '/');
        while (normalizedPath.startsWith("./"))
            normalizedPath = normalizedPath.substring(2);

        int entryIndex = -1;
        for (int i = 0; i < embeddedWebAssets->getNumEntries(); ++i)
        {
            if (const auto* entry = embeddedWebAssets->getEntry(i))
            {
                auto entryName = entry->filename.replaceCharacter('\\', '/');
                while (entryName.startsWith("./"))
                    entryName = entryName.substring(2);

                if (entryName.equalsIgnoreCase(normalizedPath))
                {
                    entryIndex = i;
                    break;
                }
            }
        }

        if (entryIndex >= 0)
        {
            if (auto stream = std::unique_ptr<juce::InputStream>(embeddedWebAssets->createStreamForEntry(entryIndex)))
            {
                juce::MemoryBlock mb;
                stream->readIntoMemoryBlock(mb);
                std::vector<std::byte> bytes(mb.getSize());
                std::memcpy(bytes.data(), mb.getData(), mb.getSize());
                return juce::WebBrowserComponent::Resource { std::move(bytes), mime };
            }
        }
    }

    return std::nullopt;
}
