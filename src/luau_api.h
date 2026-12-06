#ifndef GOLAST_LUAU_API_H
#define GOLAST_LUAU_API_H

#include <stddef.h>

#if defined(_WIN32)
#if defined(GOLAST_LUAU_BUILD)
#define GOLAST_LUAU_API __declspec(dllexport)
#else
#define GOLAST_LUAU_API __declspec(dllimport)
#endif
#else
#define GOLAST_LUAU_API __attribute__((visibility("default")))
#endif

#ifdef __cplusplus
extern "C" {
#endif

typedef struct GolastLuaRuntime GolastLuaRuntime;

GOLAST_LUAU_API GolastLuaRuntime* golast_luau_create(void);
GOLAST_LUAU_API void golast_luau_destroy(GolastLuaRuntime* runtime);
GOLAST_LUAU_API int golast_luau_run(
    GolastLuaRuntime* runtime,
    const char* source,
    size_t source_length,
    char* error_message,
    size_t error_capacity
);

#ifdef __cplusplus
}
#endif

#endif
