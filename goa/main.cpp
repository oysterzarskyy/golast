/*

LICENSED WITH GNU GPLV3

Credits to https://github.com/oysterzarskyy:

Golast, LLC., hereby disclaims all copyright interest in the program “Golast” (which is a inspiration of Roblox, inc. made by David Baszucki) written by oysterzarskyy/T. Cawley.

signature of T. Cawley 5th December 2026, first day of building was 4th of December.
T. Cawley, Founder of Golast, LLC. and its Programs, goplauncher, and Golast itself.

*/

#include "../src/goa_api.h"

#include <array>
#include <cstddef>
#include <fstream>
#include <iostream>
#include <iterator>
#include <string>

namespace {

constexpr std::size_t MaxSourceBytes = 64 * 1024;

bool runScript(GoaDialect dialect, const char* path) {
    std::ifstream file(path, std::ios::binary);
    if (!file) {
        std::cerr << "Could not open script: " << path << '\n';
        return false;
    }

    std::string source(
        std::istreambuf_iterator<char>(file),
        std::istreambuf_iterator<char>()
    );
    if (source.size() > MaxSourceBytes) {
        std::cerr << "Goa script exceeds the 64 KiB source limit.\n";
        return false;
    }

    GoaVM* vm = goa_vm_create(dialect);
    if (vm == nullptr) {
        std::cerr << "Could not create the Goa VM.\n";
        return false;
    }

    std::array<char, 512> errorMessage{};
    const int result = goa_vm_run(
        vm,
        source.data(),
        source.size(),
        errorMessage.data(),
        errorMessage.size()
    );
    if (result == 0) {
        std::cerr << "Goa script failed: " << errorMessage.data() << '\n';
        goa_vm_destroy(vm);
        return false;
    }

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
        std::cout << eventName.data() << ": " << payload.data() << '\n';
    }
    if (eventResult < 0) {
        std::cerr << "Goa event exceeded the native bridge buffer limit.\n";
        goa_vm_destroy(vm);
        return false;
    }

    goa_vm_destroy(vm);
    return true;
}

} // namespace

int main(int argc, char** argv) {
    if (argc != 3) {
        std::cerr << "Usage: GoaRunner <lua55|luau> <script.goa>\n";
        return 2;
    }
    if (goa_api_version() != GOLAST_GOA_API_VERSION) {
        std::cerr << "Goa API version does not match the shared dependency contract.\n";
        return 2;
    }

    GoaDialect dialect;
    const std::string dialectName(argv[1]);
    if (dialectName == "lua55") {
        dialect = GOA_DIALECT_LUA55;
    } else if (dialectName == "luau") {
        dialect = GOA_DIALECT_LUAU;
    } else {
        std::cerr << "Dialect must be lua55 or luau.\n";
        return 2;
    }

    return runScript(dialect, argv[2]) ? 0 : 1;
}
