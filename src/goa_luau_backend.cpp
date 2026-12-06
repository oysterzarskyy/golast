#include "goa_backend.hpp"

#include "lua.h"
#include "luacode.h"
#include "lualib.h"

#include <algorithm>
#include <cstdlib>
#include <cstring>
#include <new>

namespace {

constexpr size_t MaxSourceBytes = 64 * 1024;
constexpr size_t MaxRuntimeBytes = 32 * 1024 * 1024;
constexpr size_t MaxInterruptsPerRun = 10000;

struct LuauBackend {
    lua_State* state = nullptr;
    size_t allocatedBytes = 0;
    size_t interrupts = 0;
};

void* limitedAllocator(void* context, void* pointer, size_t oldSize, size_t newSize) {
    auto* backend = static_cast<LuauBackend*>(context);
    const size_t currentSize = pointer == nullptr ? 0 : oldSize;

    if (newSize == 0) {
        std::free(pointer);
        backend->allocatedBytes -= std::min(backend->allocatedBytes, currentSize);
        return nullptr;
    }
    if (newSize > currentSize
        && (backend->allocatedBytes > MaxRuntimeBytes
            || newSize - currentSize > MaxRuntimeBytes - backend->allocatedBytes)) {
        return nullptr;
    }

    void* resized = std::realloc(pointer, newSize);
    if (resized != nullptr) {
        if (newSize >= currentSize) backend->allocatedBytes += newSize - currentSize;
        else backend->allocatedBytes -= currentSize - newSize;
    }
    return resized;
}

void enforceInterruptBudget(lua_State* state, int) {
    auto* backend = static_cast<LuauBackend*>(lua_callbacks(state)->userdata);
    if (backend != nullptr && ++backend->interrupts > MaxInterruptsPerRun) {
        luaL_error(state, "Goa Luau instruction budget exceeded.");
    }
}

void removeGlobal(lua_State* state, const char* name) {
    lua_pushnil(state);
    lua_setglobal(state, name);
}

void writeError(char* destination, size_t capacity, const char* message) {
    if (destination == nullptr || capacity == 0) return;
    const char* value = message == nullptr ? "Goa Luau execution failed." : message;
    const size_t length = std::min(capacity - 1, std::strlen(value));
    std::memcpy(destination, value, length);
    destination[length] = '\0';
}

} // namespace

void* goa_luau_create() {
    auto* backend = new (std::nothrow) LuauBackend();
    if (backend == nullptr) return nullptr;

    backend->state = lua_newstate(limitedAllocator, backend);
    if (backend->state == nullptr) {
        delete backend;
        return nullptr;
    }

    luaL_openlibs(backend->state);
    for (const char* name : {"os", "io", "package", "debug", "dofile", "loadfile", "loadstring", "require"}) {
        removeGlobal(backend->state, name);
    }
    luaL_sandbox(backend->state);
    lua_Callbacks* callbacks = lua_callbacks(backend->state);
    callbacks->userdata = backend;
    callbacks->interrupt = enforceInterruptBudget;
    return backend;
}

void goa_luau_destroy(void* value) {
    auto* backend = static_cast<LuauBackend*>(value);
    if (backend == nullptr) return;
    if (backend->state != nullptr) lua_close(backend->state);
    delete backend;
}

int goa_luau_run(
    void* value,
    const char* source,
    size_t sourceLength,
    char* errorMessage,
    size_t errorCapacity
) {
    auto* backend = static_cast<LuauBackend*>(value);
    if (backend == nullptr || backend->state == nullptr) {
        writeError(errorMessage, errorCapacity, "The Luau VM is unavailable.");
        return 0;
    }
    if (sourceLength > MaxSourceBytes) {
        writeError(errorMessage, errorCapacity, "Source exceeds the 64 KiB limit.");
        return 0;
    }

    lua_State* state = backend->state;
    backend->interrupts = 0;
    lua_settop(state, 0);

    size_t bytecodeLength = 0;
    char* bytecode = luau_compile(source, sourceLength, nullptr, &bytecodeLength);
    if (bytecode == nullptr) {
        writeError(errorMessage, errorCapacity, "Luau compilation failed.");
        return 0;
    }

    int status = luau_load(state, "=goa", bytecode, bytecodeLength, 0);
    std::free(bytecode);
    if (status == 0) status = lua_pcall(state, 0, 0, 0);
    if (status != 0) {
        writeError(errorMessage, errorCapacity, lua_tostring(state, -1));
        lua_settop(state, 0);
        return 0;
    }

    lua_settop(state, 0);
    return 1;
}
