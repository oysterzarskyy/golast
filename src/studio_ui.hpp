#ifndef GOLAST_STUDIO_UI_HPP
#define GOLAST_STUDIO_UI_HPP

#include "studio_ai.hpp"

#include <cstddef>
#include <string>

namespace GolastStudio {

bool InitializeInterfaceAudio(std::string& error);
void ShutdownInterfaceAudio();
bool DrawInterface(
    int width,
    int height,
    char* script,
    std::size_t scriptCapacity,
    std::string& status,
    Assistant& assistant
);

} // namespace GolastStudio

#endif
