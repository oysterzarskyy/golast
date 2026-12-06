#include "goa_api.h"

#include <array>
#include <iostream>

namespace {

bool runSmoke(GoaDialect dialect, const char* label) {
    GoaVM* vm = goa_vm_create(dialect);
    if (vm == nullptr) {
        std::cerr << "Could not create " << label << " Goa VM.\n";
        return false;
    }

    constexpr char Source[] =
        "assert(os == nil and io == nil and debug == nil and package == nil)\n"
        "print(\"Goa VM initialized successfully\")";
    std::array<char, 256> errorMessage{};
    const int result = goa_vm_run(
        vm,
        Source,
        sizeof(Source) - 1,
        errorMessage.data(),
        errorMessage.size()
    );
    goa_vm_destroy(vm);

    if (result == 0) {
        std::cerr << label << " Goa smoke test failed: " << errorMessage.data() << '\n';
        return false;
    }

    constexpr char InfiniteLoop[] = "while true do end";
    if (goa_vm_run(
            vm,
            InfiniteLoop,
            sizeof(InfiniteLoop) - 1,
            errorMessage.data(),
            errorMessage.size()
        ) != 0) {
        std::cerr << label << " Goa VM did not enforce its instruction budget.\n";
        return false;
    }
    return true;
}

} // namespace

int main() {
    return runSmoke(GOA_DIALECT_LUA55, "Lua 5.5")
        && runSmoke(GOA_DIALECT_LUAU, "Luau")
        ? 0
        : 1;
}
