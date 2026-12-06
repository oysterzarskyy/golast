#ifndef GOLAST_ENGINE_API_H
#define GOLAST_ENGINE_API_H

#include <stddef.h>

#if defined(_WIN32)
#if defined(GOLAST_ENGINE_BUILD)
#define GOLAST_ENGINE_API __declspec(dllexport)
#elif defined(GOLAST_ENGINE_STATIC)
#define GOLAST_ENGINE_API
#else
#define GOLAST_ENGINE_API __declspec(dllimport)
#endif
#else
#define GOLAST_ENGINE_API __attribute__((visibility("default")))
#endif

#ifdef __cplusplus
extern "C" {
#endif

typedef struct GolastEngine GolastEngine;

typedef struct GolastPartInput {
    const char* id;
    const char* name;
    const char* shape;
    float x;
    float y;
    float z;
    float scale_x;
    float scale_y;
    float scale_z;
    const char* color;
} GolastPartInput;

typedef struct GolastBounds {
    float min_x;
    float min_y;
    float min_z;
    float max_x;
    float max_y;
    float max_z;
} GolastBounds;

GOLAST_ENGINE_API GolastEngine* golast_engine_create(void);
GOLAST_ENGINE_API void golast_engine_destroy(GolastEngine* engine);
GOLAST_ENGINE_API int golast_engine_add_part(
    GolastEngine* engine,
    const GolastPartInput* part,
    char* error_message,
    size_t error_capacity
);
GOLAST_ENGINE_API int golast_engine_add_part_material(
    GolastEngine* engine,
    const GolastPartInput* part,
    float roughness,
    float metalness,
    float clearcoat,
    char* error_message,
    size_t error_capacity
);
GOLAST_ENGINE_API size_t golast_engine_part_count(const GolastEngine* engine);
GOLAST_ENGINE_API int golast_engine_get_bounds(const GolastEngine* engine, GolastBounds* bounds);
GOLAST_ENGINE_API int golast_engine_contains_point(const GolastEngine* engine, float x, float y, float z);

#ifdef __cplusplus
}
#endif

#endif
