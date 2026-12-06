#ifndef GOLAST_PUBLIC_C_API_H
#define GOLAST_PUBLIC_C_API_H

#include "engine_api.h"

#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

typedef struct GolastPartSizeRule {
    float default_size[3];
    float min_size;
    float max_size;
    const char* scaling_rules;
} GolastPartSizeRule;

typedef struct GolastRGBColor {
    uint8_t r;
    uint8_t g;
    uint8_t b;
} GolastRGBColor;

GOLAST_ENGINE_API uint32_t golast_api_version(void);

GOLAST_ENGINE_API int golast_get_part_size_rule(
    const char* part_name,
    GolastPartSizeRule* rule
);

GOLAST_ENGINE_API int golast_get_color_rgb(
    const char* color_name,
    GolastRGBColor* color
);

#ifdef __cplusplus
}
#endif

#endif