#include "luau_api.h"

#include "goa_api.h"

#include <new>

struct GolastLuaRuntime {
    GoaVM* vm = nullptr;
};

extern "C" GolastLuaRuntime* golast_luau_create(void) {
    auto* runtime = new (std::nothrow) GolastLuaRuntime();
    if (runtime == nullptr) return nullptr;

    runtime->vm = goa_vm_create(GOA_DIALECT_LUAU);
    if (runtime->vm == nullptr) {
        delete runtime;
        return nullptr;
    }
    return runtime;
}

extern "C" void golast_luau_destroy(GolastLuaRuntime* runtime) {
    if (runtime == nullptr) return;
    goa_vm_destroy(runtime->vm);
    delete runtime;
}

extern "C" int golast_luau_run(
    GolastLuaRuntime* runtime,
    const char* source,
    size_t sourceLength,
    char* errorMessage,
    size_t errorCapacity
) {
    if (runtime == nullptr || runtime->vm == nullptr) {
        if (errorMessage != nullptr && errorCapacity > 0) {
            const char message[] = "The Goa Luau runtime is unavailable.";
            const size_t copyLength = errorCapacity < sizeof(message) ? errorCapacity - 1 : sizeof(message) - 1;
            for (size_t index = 0; index < copyLength; ++index) errorMessage[index] = message[index];
            errorMessage[copyLength] = '\0';
        }
        return 0;
    }
    return goa_vm_run(runtime->vm, source, sourceLength, errorMessage, errorCapacity);
}
