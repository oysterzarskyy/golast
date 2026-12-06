#include "goa_backend.hpp"

extern "C" {
#include "lua.h"
#include "lauxlib.h"
#include "lualib.h"
}

#include <algorithm>
#include <cstdlib>
#include <cstring>
#include <deque>
#include <new>
#include <string>
#include <utility>

namespace {

constexpr size_t MaxSourceBytes = 64 * 1024;
constexpr size_t MaxRuntimeBytes = 32 * 1024 * 1024;
constexpr size_t MaxInstructionChecks = 1000;
constexpr int InstructionCheckInterval = 1000;
constexpr size_t MaxEventNameBytes = 128;
constexpr size_t MaxEventPayloadBytes = 8192;
constexpr size_t MaxQueuedEvents = 1024;

struct ScriptEvent {
    std::string name;
    std::string payload;
};

struct Lua55Backend {
    lua_State* state = nullptr;
    size_t allocatedBytes = 0;
    size_t instructionChecks = 0;
    std::deque<ScriptEvent> events;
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

int emitEvent(lua_State* state, const char* forcedName = nullptr) {
    auto** backendSlot = static_cast<Lua55Backend**>(lua_getextraspace(state));
    if (backendSlot == nullptr || *backendSlot == nullptr) {
        return luaL_error(state, "Goa event bridge is unavailable.");
    }
    int firstArgument = lua_istable(state, 1) ? 2 : 1;
    size_t nameLength = 0;
    size_t payloadLength = 0;
    const char* name = forcedName == nullptr
        ? luaL_checklstring(state, firstArgument, &nameLength)
        : forcedName;
    if (forcedName != nullptr) nameLength = std::strlen(forcedName);
    const char* payload = luaL_optlstring(state, firstArgument + (forcedName == nullptr ? 1 : 0), "", &payloadLength);
    if (nameLength == 0 || nameLength > MaxEventNameBytes || payloadLength > MaxEventPayloadBytes
        || std::memchr(name, '\0', nameLength) != nullptr
        || std::memchr(payload, '\0', payloadLength) != nullptr) {
        return luaL_error(state, "Goa event name or payload exceeds its safe size limit.");
    }
    if ((*backendSlot)->events.size() >= MaxQueuedEvents) {
        return luaL_error(state, "Goa event queue is full.");
    }
    (*backendSlot)->events.push_back({
        std::string(name, nameLength),
        std::string(payload, payloadLength),
    });
    return 0;
}

int fireWorkspaceSignal(lua_State* state) {
    return emitEvent(state);
}

int fireRemoteEvent(lua_State* state) {
    return emitEvent(state, "RemoteEvent.Fired");
}

int getService(lua_State* state) {
    const int argument = lua_istable(state, 1) ? 2 : 1;
    const char* serviceName = luaL_checkstring(state, argument);
    if (std::strcmp(serviceName, "Workspace") == 0 || std::strcmp(serviceName, "workspace") == 0) {
        lua_getglobal(state, "workspace");
        return 1;
    }
    if (std::strcmp(serviceName, "Players") == 0) {
        lua_getglobal(state, "Players");
        return 1;
    }
    lua_pushnil(state);
    return 1;
}

int spawnTask(lua_State* state) {
    luaL_checktype(state, 1, LUA_TFUNCTION);
    lua_pushvalue(state, 1);
    const int status = lua_pcall(state, 0, 0, 0);
    if (status != LUA_OK) return lua_error(state);
    return 0;
}

int rejectGlobalWrite(lua_State* state) {
    return luaL_error(state, "Goa sandbox does not allow creating or replacing globals.");
}

void installServices(lua_State* state) {
    lua_newtable(state);
    lua_pushcfunction(state, fireWorkspaceSignal);
    lua_setfield(state, -2, "FireSignal");
    lua_setglobal(state, "workspace");

    lua_newtable(state);
    lua_setglobal(state, "Players");

    lua_newtable(state);
    lua_pushcfunction(state, getService);
    lua_setfield(state, -2, "GetService");
    lua_setglobal(state, "game");

    lua_newtable(state);
    lua_pushcfunction(state, fireRemoteEvent);
    lua_setfield(state, -2, "FireServer");
    lua_setglobal(state, "RemoteEvent");

    lua_newtable(state);
    lua_pushliteral(state, "GoaScript");
    lua_setfield(state, -2, "Name");
    lua_setglobal(state, "script");

    lua_newtable(state);
    lua_pushcfunction(state, [](lua_State* thread) {
        lua_pushnumber(thread, 0);
        return 1;
    });
    lua_setfield(state, -2, "wait");
    lua_pushcfunction(state, spawnTask);
    lua_setfield(state, -2, "spawn");
    lua_setglobal(state, "task");
}

void installScriptEnvironment(lua_State* state) {
    lua_newtable(state);
    lua_newtable(state);
    lua_pushglobaltable(state);
    lua_setfield(state, -2, "__index");
    lua_pushcfunction(state, rejectGlobalWrite);
    lua_setfield(state, -2, "__newindex");
    lua_pushboolean(state, 0);
    lua_setfield(state, -2, "__metatable");
    lua_setmetatable(state, -2);
    lua_pushliteral(state, "_G");
    lua_pushvalue(state, -2);
    lua_rawset(state, -3);
    lua_setupvalue(state, -2, 1);
}

int popEvent(
    std::deque<ScriptEvent>& events,
    char* eventName,
    size_t eventNameCapacity,
    char* payload,
    size_t payloadCapacity
) {
    if (events.empty()) return 0;
    const ScriptEvent& event = events.front();
    if (eventNameCapacity <= event.name.size() || payloadCapacity <= event.payload.size()) return -1;
    std::memcpy(eventName, event.name.data(), event.name.size());
    eventName[event.name.size()] = '\0';
    std::memcpy(payload, event.payload.data(), event.payload.size());
    payload[event.payload.size()] = '\0';
    events.pop_front();
    return 1;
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
    for (const char* name : {
        "os", "io", "package", "debug", "coroutine", "dofile", "loadfile",
        "load", "require", "rawset", "setmetatable"
    }) {
        removeGlobal(backend->state, name);
    }
    installServices(backend->state);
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
    if (status == LUA_OK) {
        installScriptEnvironment(state);
        status = lua_pcall(state, 0, 0, 0);
    }
    if (status != LUA_OK) {
        writeError(errorMessage, errorCapacity, lua_tostring(state, -1));
        lua_settop(state, 0);
        return 0;
    }

    lua_settop(state, 0);
    return 1;
}

int goa_lua55_pop_event(
    void* value,
    char* eventName,
    size_t eventNameCapacity,
    char* payload,
    size_t payloadCapacity
) {
    auto* backend = static_cast<Lua55Backend*>(value);
    if (backend == nullptr || eventName == nullptr || payload == nullptr) return -1;
    return popEvent(backend->events, eventName, eventNameCapacity, payload, payloadCapacity);
}
