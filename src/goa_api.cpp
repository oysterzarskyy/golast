#include "goa_api.h"

#include "goa_backend.hpp"

#include <algorithm>
#include <cstring>
#include <deque>
#include <mutex>
#include <new>

struct GoaVM {
    GoaDialect dialect;
    void* backend;
    std::mutex mutex;
};

namespace {

void writeError(char* destination, size_t capacity, const char* message) {
    if (destination == nullptr || capacity == 0) return;
    const char* value = message == nullptr ? "Goa VM operation failed." : message;
    const size_t length = std::min(capacity - 1, std::strlen(value));
    std::memcpy(destination, value, length);
    destination[length] = '\0';
}

} // namespace

extern "C" unsigned int goa_api_version(void) {
    return GOLAST_GOA_API_VERSION;
}

extern "C" GoaVM* goa_vm_create(GoaDialect dialect) {
    void* backend = nullptr;
    switch (dialect) {
    case GOA_DIALECT_LUA55:
        backend = goa_lua55_create();
        break;
    case GOA_DIALECT_LUAU:
        backend = goa_luau_create();
        break;
    default:
        return nullptr;
    }

    if (backend == nullptr) return nullptr;
    auto* vm = new (std::nothrow) GoaVM{dialect, backend, {}};
    if (vm == nullptr) {
        if (dialect == GOA_DIALECT_LUA55) goa_lua55_destroy(backend);
        else goa_luau_destroy(backend);
    }
    return vm;
}

extern "C" void goa_vm_destroy(GoaVM* vm) {
    if (vm == nullptr) return;
    if (vm->dialect == GOA_DIALECT_LUA55) goa_lua55_destroy(vm->backend);
    else goa_luau_destroy(vm->backend);
    delete vm;
}

extern "C" int goa_vm_run(
    GoaVM* vm,
    const char* source,
    size_t sourceLength,
    char* errorMessage,
    size_t errorCapacity
) {
    if (vm == nullptr || source == nullptr) {
        writeError(errorMessage, errorCapacity, "A Goa VM and source string are required.");
        return 0;
    }

    std::lock_guard<std::mutex> lock(vm->mutex);
    if (errorMessage != nullptr && errorCapacity > 0) errorMessage[0] = '\0';
    if (vm->dialect == GOA_DIALECT_LUA55) {
        return goa_lua55_run(vm->backend, source, sourceLength, errorMessage, errorCapacity);
    }
    return goa_luau_run(vm->backend, source, sourceLength, errorMessage, errorCapacity);
}

extern "C" int goa_vm_pop_event(
    GoaVM* vm,
    char* eventName,
    size_t eventNameCapacity,
    char* payload,
    size_t payloadCapacity
) {
    if (vm == nullptr || eventName == nullptr || payload == nullptr) return -1;
    std::lock_guard<std::mutex> lock(vm->mutex);
    if (vm->dialect == GOA_DIALECT_LUA55) {
        return goa_lua55_pop_event(vm->backend, eventName, eventNameCapacity, payload, payloadCapacity);
    }
    return goa_luau_pop_event(vm->backend, eventName, eventNameCapacity, payload, payloadCapacity);
}
