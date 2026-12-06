#include "studio_ui.hpp"

#include "imgui.h"
#include "raylib.h"

#include <algorithm>
#include <cfloat>
#include <cmath>
#include <cstdint>
#include <vector>

namespace {

constexpr ImVec4 PanelColor{0.169f, 0.176f, 0.188f, 1.0f};
constexpr ImVec4 HeaderColor{0.106f, 0.114f, 0.122f, 1.0f};
constexpr ImVec4 AccentColor{0.0f, 0.635f, 1.0f, 1.0f};
Sound clickSound{};
bool hasClickSound = false;

bool button(const char* label, ImVec2 size = ImVec2(0, 0)) {
    const bool clicked = ImGui::Button(label, size);
    if (clicked && hasClickSound) PlaySound(clickSound);
    return clicked;
}

void placeWindow(const char* name, ImVec2 position, ImVec2 size, ImGuiWindowFlags flags = 0) {
    ImGui::SetNextWindowPos(position, ImGuiCond_Always);
    ImGui::SetNextWindowSize(size, ImGuiCond_Always);
    ImGui::Begin(name, nullptr, flags | ImGuiWindowFlags_NoMove | ImGuiWindowFlags_NoResize
        | ImGuiWindowFlags_NoCollapse | ImGuiWindowFlags_NoSavedSettings);
}

} // namespace

namespace GolastStudio {

bool InitializeInterfaceAudio(std::string& error) {
    if (!IsAudioDeviceReady()) InitAudioDevice();
    if (!IsAudioDeviceReady()) {
        error = "Raylib audio device is unavailable.";
        return false;
    }

    constexpr unsigned int sampleRate = 44100;
    constexpr unsigned int sampleCount = 2646;
    std::vector<std::int16_t> samples(sampleCount);
    for (unsigned int index = 0; index < sampleCount; ++index) {
        const float progress = static_cast<float>(index) / sampleRate;
        const float envelope = 1.0f - static_cast<float>(index) / sampleCount;
        const float sample = std::sin(2.0f * 3.14159265f * 880.0f * progress) * envelope * 0.15f;
        samples[index] = static_cast<std::int16_t>(sample * 32767.0f);
    }
    Wave wave{};
    wave.frameCount = sampleCount;
    wave.sampleRate = sampleRate;
    wave.sampleSize = 16;
    wave.channels = 1;
    wave.data = samples.data();
    clickSound = LoadSoundFromWave(wave);
    hasClickSound = IsSoundValid(clickSound);
    if (!hasClickSound) {
        error = "Could not create the synthetic UI click sound.";
        return false;
    }
    return true;
}

void ShutdownInterfaceAudio() {
    if (hasClickSound) UnloadSound(clickSound);
    hasClickSound = false;
}

bool DrawInterface(
    int width,
    int height,
    char* script,
    std::size_t scriptCapacity,
    std::string& status,
    Assistant& assistant
) {
    static char partName[64] = "Part";
    static char assistantPrompt[4097]{};
    const float topHeight = 38.0f;
    const float leftWidth = std::clamp(width * 0.17f, 180.0f, 260.0f);
    const float rightWidth = std::clamp(width * 0.19f, 210.0f, 300.0f);
    const float bottomHeight = std::clamp(height * 0.27f, 150.0f, 240.0f);
    const float centerWidth = std::max(100.0f, static_cast<float>(width) - leftWidth - rightWidth);
    const float centerHeight = std::max(100.0f, static_cast<float>(height) - topHeight - bottomHeight);
    const ImGuiWindowFlags fixedPanelFlags = ImGuiWindowFlags_NoTitleBar | ImGuiWindowFlags_NoScrollbar;
    bool runScript = false;

    ImGui::PushStyleColor(ImGuiCol_WindowBg, HeaderColor);
    ImGui::PushStyleColor(ImGuiCol_Button, PanelColor);
    ImGui::PushStyleColor(ImGuiCol_ButtonHovered, ImVec4(0.20f, 0.22f, 0.24f, 1.0f));
    ImGui::PushStyleColor(ImGuiCol_ButtonActive, AccentColor);
    ImGui::PushStyleVar(ImGuiStyleVar_WindowPadding, ImVec2(8.0f, 6.0f));
    placeWindow("Golast Studio Topbar", ImVec2(0, 0), ImVec2(static_cast<float>(width), topHeight), fixedPanelFlags);
    ImGui::TextColored(AccentColor, "GOLAST");
    ImGui::SameLine();
    ImGui::TextDisabled("Studio  |  Tiramisù");
    ImGui::SameLine();
    button("Menu");
    ImGui::SameLine();
    button("Chat");
    ImGui::SameLine();
    button("Inventory");
    ImGui::SameLine();
    button("Players");
    ImGui::SameLine();
    button("File");
    ImGui::SameLine();
    button("Edit");
    ImGui::SameLine();
    button("View");
    ImGui::SameLine();
    button("Test");
    ImGui::SameLine();
    button("Publish");
    ImGui::SameLine(static_cast<float>(width) - 125.0f);
    if (button("Run", ImVec2(84.0f, 25.0f))) {
        runScript = true;
    }
    ImGui::End();
    ImGui::PopStyleVar();
    ImGui::PopStyleColor(4);

    ImGui::PushStyleColor(ImGuiCol_WindowBg, PanelColor);
    ImGui::PushStyleVar(ImGuiStyleVar_WindowPadding, ImVec2(10.0f, 9.0f));

    placeWindow("Explorer", ImVec2(0, topHeight), ImVec2(leftWidth, centerHeight), fixedPanelFlags);
    ImGui::Text("Explorer");
    ImGui::Separator();
    ImGui::Text("Workspace");
    ImGui::Indent();
    ImGui::BulletText("Camera");
    ImGui::BulletText("Terrain");
    ImGui::BulletText("Part");
    ImGui::Unindent();
    ImGui::Text("Players");
    ImGui::End();

    placeWindow(
        "Properties",
        ImVec2(static_cast<float>(width) - rightWidth, topHeight),
        ImVec2(rightWidth, centerHeight),
        fixedPanelFlags
    );
    ImGui::Text("Properties");
    ImGui::Separator();
    ImGui::TextDisabled("Part");
    ImGui::Spacing();
    ImGui::Text("Name");
    ImGui::InputText("##part-name", partName, sizeof(partName));
    ImGui::Text("Position");
    ImGui::TextDisabled("X   0.00");
    ImGui::TextDisabled("Y   1.00");
    ImGui::TextDisabled("Z   0.00");
    ImGui::Text("Material");
    ImGui::TextDisabled("SmoothPlastic");
    ImGui::End();

    placeWindow(
        "Viewport",
        ImVec2(leftWidth, topHeight),
        ImVec2(centerWidth, centerHeight),
        fixedPanelFlags | ImGuiWindowFlags_NoBackground
    );
    ImGui::SetCursorPos(ImVec2(12.0f, 12.0f));
    ImGui::TextColored(AccentColor, "3D VIEWPORT");
    ImGui::SameLine();
    ImGui::TextDisabled("  Perspective");
    ImGui::End();

    placeWindow(
        "Script and Output",
        ImVec2(leftWidth, static_cast<float>(height) - bottomHeight),
        ImVec2(centerWidth, bottomHeight),
        fixedPanelFlags
    );
    if (ImGui::BeginTabBar("StudioBottomTabs")) {
        if (ImGui::BeginTabItem("Goa Script")) {
            ImGui::InputTextMultiline(
                "##GoaScript",
                script,
                scriptCapacity,
                ImVec2(-FLT_MIN, std::max(56.0f, bottomHeight - 80.0f))
            );
            if (button("Run Script")) {
                runScript = true;
            }
            ImGui::SameLine();
            ImGui::TextDisabled("%s", status.c_str());
            ImGui::EndTabItem();
        }
        if (ImGui::BeginTabItem("Output")) {
            ImGui::TextWrapped("%s", status.c_str());
            ImGui::EndTabItem();
        }
        if (ImGui::BeginTabItem("Easel AI")) {
            ImGui::InputTextMultiline(
                "##EaselPrompt",
                assistantPrompt,
                sizeof(assistantPrompt),
                ImVec2(-FLT_MIN, 68.0f)
            );
            if (button("Ask local Easel AI") && !assistant.Busy()) {
                assistant.Submit(assistantPrompt);
            }
            ImGui::SameLine();
            ImGui::TextDisabled("%s", assistant.Status().c_str());
            if (!assistant.Response().empty()) {
                ImGui::BeginChild("EaselResponse", ImVec2(0, 60.0f), true);
                ImGui::TextWrapped("%s", assistant.Response().c_str());
                ImGui::EndChild();
            }
            ImGui::EndTabItem();
        }
        ImGui::EndTabBar();
    }
    ImGui::End();

    ImGui::PopStyleVar();
    ImGui::PopStyleColor();
    return runScript;
}

} // namespace GolastStudio
