cmake_minimum_required(VERSION 3.22)

project(DecayDelay VERSION 1.0.0 LANGUAGES C CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)
set(CMAKE_POSITION_INDEPENDENT_CODE ON)

if(APPLE)
    set(CMAKE_OSX_DEPLOYMENT_TARGET "12.0" CACHE STRING "Minimum macOS deployment target")
endif()

if(MSVC)
    set(CMAKE_MSVC_RUNTIME_LIBRARY "MultiThreaded$<$<CONFIG:Debug>:Debug>")
endif()

# ==============================================================================
# Locate or Fetch JUCE 8
# ==============================================================================
set(JUCE_DIR "" CACHE PATH "Optional path to a local JUCE 8 checkout")

if(JUCE_DIR AND EXISTS "${JUCE_DIR}/CMakeLists.txt")
    add_subdirectory("${JUCE_DIR}" "${CMAKE_BINARY_DIR}/JUCE" EXCLUDE_FROM_ALL)
else()
    include(FetchContent)
    FetchContent_Declare(
        JUCE
        GIT_REPOSITORY https://github.com/juce-framework/JUCE.git
        GIT_TAG        8.0.6
        GIT_SHALLOW    TRUE
    )
    FetchContent_MakeAvailable(JUCE)
endif()

# ==============================================================================
# Bundle Built React/Vite Web UI (dist/) into BinaryData
# ==============================================================================
set(WEB_DIST_DIR "${CMAKE_CURRENT_SOURCE_DIR}/dist")
set(WEB_UI_GEN_DIR "${CMAKE_BINARY_DIR}/generated")
set(WEB_UI_ZIP "${WEB_UI_GEN_DIR}/web_ui.zip")

if(NOT EXISTS "${WEB_DIST_DIR}/index.html")
    message(FATAL_ERROR
        "Built React/Vite assets were not found at '${WEB_DIST_DIR}/index.html'.\n"
        "Run 'npm ci && npm run build' before configuring CMake."
    )
endif()

file(MAKE_DIRECTORY "${WEB_UI_GEN_DIR}")
execute_process(
    COMMAND "${CMAKE_COMMAND}" -E tar cf "${WEB_UI_ZIP}" --format=zip .
    WORKING_DIRECTORY "${WEB_DIST_DIR}"
    RESULT_VARIABLE ZIP_RESULT
)
if(NOT ZIP_RESULT EQUAL 0)
    message(FATAL_ERROR "Failed to archive '${WEB_DIST_DIR}' into '${WEB_UI_ZIP}'.")
endif()

juce_add_binary_data(DecayDelayWebAssets
    HEADER_NAME "BinaryData.h"
    NAMESPACE BinaryData
    SOURCES "${WEB_UI_ZIP}"
)
set_target_properties(DecayDelayWebAssets PROPERTIES POSITION_INDEPENDENT_CODE TRUE)

# ==============================================================================
# Plugin Formats per Platform
# ==============================================================================
if(APPLE)
    set(PLUGIN_FORMATS AU VST3 Standalone)
else()
    set(PLUGIN_FORMATS VST3 Standalone)
endif()

# ==============================================================================
# Main JUCE 8 Audio Plugin Target
# ==============================================================================
juce_add_plugin(DecayDelay
    COMPANY_NAME "Modular Sound Technologies"
    COMPANY_WEBSITE "https://modularsoundtechnologies.com"
    COMPANY_EMAIL "support@modularsoundtechnologies.com"
    BUNDLE_ID "com.modularsoundtechnologies.decaydelay"
    IS_SYNTH FALSE
    NEEDS_MIDI_INPUT FALSE
    NEEDS_MIDI_OUTPUT FALSE
    IS_MIDI_EFFECT FALSE
    EDITOR_WANTS_KEYBOARD_FOCUS TRUE
    COPY_PLUGIN_AFTER_BUILD FALSE
    PLUGIN_MANUFACTURER_CODE MSTh
    PLUGIN_CODE DcDl
    FORMATS ${PLUGIN_FORMATS}
    PRODUCT_NAME "Decay Delay"
    NEEDS_WEB_BROWSER TRUE
    NEEDS_WEBVIEW2 TRUE
)

target_sources(DecayDelay PRIVATE
    Source/PluginProcessor.h
    Source/PluginProcessor.cpp
    Source/PluginEditor.h
    Source/PluginEditor.cpp
    Source/PresetManager.h
    Source/PresetManager.cpp
    Source/dsp/TapeDecayDelay.h
    Source/dsp/TapeDecayDelay.cpp
)

target_include_directories(DecayDelay PRIVATE
    "${CMAKE_CURRENT_SOURCE_DIR}/Source"
)

target_compile_definitions(DecayDelay PUBLIC
    JUCE_WEB_BROWSER=1
    JUCE_USE_CURL=0
    JUCE_VST3_CAN_REPLACE_VST2=0
    JUCE_DISPLAY_SPLASH_SCREEN=0
    JUCE_REPORT_APP_USAGE=0
    JUCE_STRICT_REFCOUNTEDPOINTER=1
    $<$<PLATFORM_ID:Windows>:JUCE_USE_WIN_WEBVIEW2_WITH_STATIC_LINKING=1>
)

target_link_libraries(DecayDelay
    PRIVATE
        DecayDelayWebAssets
        juce::juce_audio_processors
        juce::juce_audio_plugin_client
        juce::juce_audio_utils
        juce::juce_dsp
        juce::juce_gui_extra
    PUBLIC
        juce::juce_recommended_config_flags
        juce::juce_recommended_lto_flags
        juce::juce_recommended_warning_flags
)

# ==============================================================================
# Copy Web UI Assets into Every Platform Binary Resource Directory
# ==============================================================================
foreach(FORMAT_NAME IN LISTS PLUGIN_FORMATS)
    set(FORMAT_TARGET "DecayDelay_${FORMAT_NAME}")
    if(TARGET ${FORMAT_TARGET})
        if(APPLE)
            add_custom_command(TARGET ${FORMAT_TARGET} POST_BUILD
                COMMAND "${CMAKE_COMMAND}" -E make_directory "$<TARGET_BUNDLE_CONTENT_DIR:${FORMAT_TARGET}>/Resources/WebUI"
                COMMAND "${CMAKE_COMMAND}" -E copy_directory "${WEB_DIST_DIR}" "$<TARGET_BUNDLE_CONTENT_DIR:${FORMAT_TARGET}>/Resources/WebUI"
                COMMENT "Copying React/Vite dist assets into ${FORMAT_TARGET} macOS bundle Resources/WebUI"
            )
        else()
            add_custom_command(TARGET ${FORMAT_TARGET} POST_BUILD
                COMMAND "${CMAKE_COMMAND}" -E make_directory "$<TARGET_FILE_DIR:${FORMAT_TARGET}>/Resources/WebUI"
                COMMAND "${CMAKE_COMMAND}" -E copy_directory "${WEB_DIST_DIR}" "$<TARGET_FILE_DIR:${FORMAT_TARGET}>/Resources/WebUI"
                COMMENT "Copying React/Vite dist assets into ${FORMAT_TARGET} Resources/WebUI"
            )
        endif()
    endif()
endforeach()
