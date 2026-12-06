#include "goa_backend.hpp"

extern "C" {
#include "lua.h"
#include "lauxlib.h"
#include "lualib.h"
}

#include <algorithm>
#include <cstdlib>
#include <cstring>
#include <new>

namespace {

constexpr size_t MaxSourceBytes = 64 * 1024;
constexpr size_t MaxRuntimeBytes = 32 * 1024 * 1024;
constexpr size_t MaxInstructionChecks = 1000;
constexpr int InstructionCheckInterval = 1000;

struct Lua55Backend {
    lua_State* state = nullptr;
    size_t allocatedBytes = 0;
    size_t instructionChecks = 0;
};

void* limitedAllocator(void* context, void* pointer, size_t oldSize, size_t newSize) {
    auto* backend = static_cast<Lua55Backend*>(context);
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

void enforceInstructionBudget(lua_State* state, lua_Debug*) {
    auto** backend = static_cast<Lua55Backend**>(lua_getextraspace(state));
    if (backend != nullptr && *backend != nullptr
        && ++(*backend)->instructionChecks > MaxInstructionChecks) {
        luaL_error(state, "Goa Lua instruction budget exceeded.");
    }
}

void removeGlobal(lua_State* state, const char* name) {
    lua_pushnil(state);
    lua_setglobal(state, name);
}

void writeError(char* destination, size_t capacity, const char* message) {
    if (destination == nullptr || capacity == 0) return;
    const char* value = message == nullptr ? "Goa Lua execution failed." : message;
    const size_t length = std::min(capacity - 1, std::strlen(value));
    std::memcpy(destination, value, length);
    destination[length] = '\0';
}

} // namespace

void* goa_lua55_create() {
    auto* backend = new (std::nothrow) Lua55Backend();
    if (backend == nullptr) return nullptr;

    backend->state = lua_newstate(limitedAllocator, backend, 0);
    if (backend->state == nullptr) {
        delete backend;
        return nullptr;
    }

    *static_cast<Lua55Backend**>(lua_getextraspace(backend->state)) = backend;
    luaL_openlibs(backend->state);
    for (const char* name : {"os", "io", "package", "debug", "dofile", "loadfile", "load", "require"}) {
        removeGlobal(backend->state, name);
    }
    lua_sethook(backend->state, enforceInstructionBudget, LUA_MASKCOUNT, InstructionCheckInterval);
    return backend;
}

void goa_lua55_destroy(void* value) {
    auto* backend = static_cast<Lua55Backend*>(value);
    if (backend == nullptr) return;
    if (backend->state != nullptr) lua_close(backend->state);
    delete backend;
}

int goa_lua55_run(
    void* value,
    const char* source,
    size_t sourceLength,
    char* errorMessage,
    size_t errorCapacity
) {
    auto* backend = static_cast<Lua55Backend*>(value);
    if (backend == nullptr || backend->state == nullptr) {
        writeError(errorMessage, errorCapacity, "The Lua 5.5 VM is unavailable.");
        return 0;
    }
    if (sourceLength > MaxSourceBytes) {
        writeError(errorMessage, errorCapacity, "Source exceeds the 64 KiB limit.");
        return 0;
    }

    lua_State* state = backend->state;
    backend->instructionChecks = 0;
    lua_settop(state, 0);

    int status = luaL_loadbufferx(state, source, sourceLength, "=goa", "t");
    if (status == LUA_OK) status = lua_pcall(state, 0, 0, 0);
    if (status != LUA_OK) {
        writeError(errorMessage, errorCapacity, lua_tostring(state, -1));
        lua_settop(state, 0);
        return 0;
    }

    lua_settop(state, 0);
    return 1;
}
