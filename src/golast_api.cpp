#include "include/golast.h"
#include "include/studioDetails.hpp"

#include <cstring>

#if defined(GOLAST_ASM_API_AVAILABLE)
extern "C" uint32_t golast_asm_api_version(void);
#else
extern "C" uint32_t golast_asm_api_version(void) {
    return 1;
}
#endif

extern "C" uint32_t golast_api_version(void) {
    return golast_asm_api_version();
}

extern "C" int golast_get_part_size_rule(
    const char* partName,
    GolastPartSizeRule* rule
) {
    if (partName == nullptr || rule == nullptr) return 0;

    for (const auto& entry : Golast::PartRules) {
        if (std::strcmp(entry.first.c_str(), partName) != 0) continue;

        *rule = {
            {
                entry.second.defaultSize[0],
                entry.second.defaultSize[1],
                entry.second.defaultSize[2],
            },
            entry.second.minSize,
            entry.second.maxSize,
            entry.second.scalingRules.c_str(),
        };
        return 1;
    }

    return 0;
}

extern "C" int golast_get_color_rgb(
    const char* colorName,
    GolastRGBColor* color
) {
    if (colorName == nullptr || color == nullptr) return 0;

    for (const auto& entry : Golast::Colors) {
        if (std::strcmp(entry.first.c_str(), colorName) != 0) continue;

        *color = {entry.second.r, entry.second.g, entry.second.b};
        return 1;
    }

    return 0;
}
