#include "goa_api.h"
#include "studio_ui.hpp"

#include "raylib.h"
#include "rlImGui.h"

#include <array>
#include <cstring>
#include <initializer_list>
#include <iostream>
#include <string>

namespace {

bool smokeTest() {
    for (const GoaDialect dialect : {GOA_DIALECT_LUA55, GOA_DIALECT_LUAU}) {
        GoaVM* vm = goa_vm_create(dialect);
        if (vm == nullptr) return false;
        constexpr char source[] = "assert(workspace ~= nil and game ~= nil and task ~= nil)";
        std::array<char, 256> error{};
        const int result = goa_vm_run(vm, source, sizeof(source) - 1, error.data(), error.size());
        goa_vm_destroy(vm);
        if (result == 0) {
            std::cerr << "Studio Goa smoke test failed: " << error.data() << '\n';
            return false;
        }
    }
    return true;
}

} // namespace

int main(int argc, char** argv) {
    if (argc == 2 && std::strcmp(argv[1], "--smoke-test") == 0) {
        return smokeTest() ? 0 : 1;
    }

    SetConfigFlags(FLAG_WINDOW_RESIZABLE | FLAG_MSAA_4X_HINT);
    InitWindow(1440, 900, "Golast Studio 1.0 - Tiramisù");
    SetTargetFPS(60);
    rlImGuiSetup(true);
    std::string audioError;
    if (!GolastStudio::InitializeInterfaceAudio(audioError)) {
        std::cerr << "Studio audio disabled: " << audioError << '\n';
    }

    const Camera3D camera{
        Vector3{8.0f, 7.0f, 10.0f},
        Vector3{0.0f, 0.0f, 0.0f},
        Vector3{0.0f, 1.0f, 0.0f},
        45.0f,
        CAMERA_PERSPECTIVE,
    };
    GoaVM* vm = goa_vm_create(GOA_DIALECT_LUAU);
    if (vm == nullptr) {
        rlImGuiShutdown();
        CloseWindow();
        std::cerr << "Could not initialize the Goa Luau VM.\n";
        return 1;
    }

    std::array<char, 8192> script{};
    constexpr char initialScript[] = "print(\"Goa VM initialized successfully\")";
    std::memcpy(script.data(), initialScript, sizeof(initialScript));
    std::string status = "Ready";
    GolastStudio::Assistant assistant;

    while (!WindowShouldClose()) {
        BeginDrawing();
        ClearBackground(Color{35, 37, 39, 255});
        BeginMode3D(camera);
        DrawGrid(32, 1.0f);
        DrawCube(Vector3{0.0f, 1.0f, 0.0f}, 2.0f, 2.0f, 2.0f, Color{0, 120, 190, 255});
        DrawCubeWires(Vector3{0.0f, 1.0f, 0.0f}, 2.0f, 2.0f, 2.0f, Color{150, 200, 230, 255});
        EndMode3D();

        rlImGuiBegin();
        assistant.Update();
        const int width = GetScreenWidth();
        const int height = GetScreenHeight();
        if (GolastStudio::DrawInterface(width, height, script.data(), script.size(), status, assistant)) {
            std::array<char, 512> error{};
            const int result = goa_vm_run(vm, script.data(), std::strlen(script.data()), error.data(), error.size());
            std::string latestEvent;
            std::array<char, 129> eventName{};
            std::array<char, 8193> payload{};
            int eventResult = 0;
            while ((eventResult = goa_vm_pop_event(
                vm,
                eventName.data(),
                eventName.size(),
                payload.data(),
                payload.size()
            )) == 1) {
                latestEvent = std::string(eventName.data()) + ": " + payload.data();
            }
            if (eventResult < 0) {
                status = "Goa event exceeded the Studio bridge limit";
            } else if (result == 0) {
                status = std::string("Script error: ") + error.data();
            } else if (!latestEvent.empty()) {
                status = std::string("Event: ") + latestEvent;
            } else {
                status = "Script completed successfully";
            }
        }
        rlImGuiEnd();
        EndDrawing();
    }

    goa_vm_destroy(vm);
    GolastStudio::ShutdownInterfaceAudio();
    rlImGuiShutdown();
    if (IsAudioDeviceReady()) CloseAudioDevice();
    CloseWindow();
    return 0;
}
