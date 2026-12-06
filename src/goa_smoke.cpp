#include "goa_api.h"

#include <array>
#include <cstring>
#include <iostream>

namespace {

bool runSmoke(GoaDialect dialect, const char* label) {
    GoaVM* vm = goa_vm_create(dialect);
    if (vm == nullptr) {
        std::cerr << "Could not create " << label << " Goa VM.\n";
        return false;
    }

    constexpr char Source[] =
        "assert(os == nil and io == nil and debug == nil and package == nil and coroutine == nil)\n"
        "workspace:FireSignal(\"Part.Touched\", \"part-1\")\n"
        "RemoteEvent:FireServer(\"message\")\n"
        "print(\"Goa VM initialized successfully\")";
    std::array<char, 256> errorMessage{};
    const int result = goa_vm_run(
        vm,
        Source,
        sizeof(Source) - 1,
        errorMessage.data(),
        errorMessage.size()
    );
    if (result == 0) {
        std::cerr << label << " Goa smoke test failed: " << errorMessage.data() << '\n';
        goa_vm_destroy(vm);
        return false;
    }

    std::array<char, 128> eventName{};
    std::array<char, 256> payload{};
    if (goa_vm_pop_event(vm, eventName.data(), eventName.size(), payload.data(), payload.size()) != 1
        || std::strcmp(eventName.data(), "Part.Touched") != 0
        || std::strcmp(payload.data(), "part-1") != 0
        || goa_vm_pop_event(vm, eventName.data(), eventName.size(), payload.data(), payload.size()) != 1
        || std::strcmp(eventName.data(), "RemoteEvent.Fired") != 0
        || std::strcmp(payload.data(), "message") != 0) {
        std::cerr << label << " Goa event bridge returned an invalid signal.\n";
        goa_vm_destroy(vm);
        return false;
    }

    constexpr char GlobalWrite[] = "unexpectedGlobal = true";
    if (goa_vm_run(
            vm,
            GlobalWrite,
            sizeof(GlobalWrite) - 1,
            errorMessage.data(),
            errorMessage.size()
        ) != 0) {
        std::cerr << label << " Goa sandbox allowed an unexpected global write.\n";
        goa_vm_destroy(vm);
        return false;
    }

    constexpr char InfiniteLoop[] = "while true do end";
    if (goa_vm_run(
            vm,
            InfiniteLoop,
            sizeof(InfiniteLoop) - 1,
            errorMessage.data(),
            errorMessage.size()
        ) == 0) {
        std::cerr << label << " Goa VM did not enforce its instruction budget.\n";
        goa_vm_destroy(vm);
        return false;
    }
    goa_vm_destroy(vm);
    return true;
}

} // namespace

int main() {
    if (goa_api_version() != GOLAST_GOA_API_VERSION) {
        std::cerr << "Goa API version does not match the shared dependency contract.\n";
        return 1;
    }
    return runSmoke(GOA_DIALECT_LUA55, "Lua 5.5")
        && runSmoke(GOA_DIALECT_LUAU, "Luau")
        ? 0
        : 1;
}
