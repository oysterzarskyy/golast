#ifndef GOLAST_PUBLIC_CPP_API_HPP
#define GOLAST_PUBLIC_CPP_API_HPP

#include "engine.hpp"
#include "golast.h"
#include "studioDetails.hpp"

#include <string>

namespace Golast {

inline const PartSizeRule* findPartSizeRule(const std::string& name) noexcept {
    const auto found = PartRules.find(name);
    return found == PartRules.end() ? nullptr : &found->second;
}

inline const Color3RGB* findColor(const std::string& name) noexcept {
    const auto found = Colors.find(name);
    return found == Colors.end() ? nullptr : &found->second;
}

} // namespace Golast

#endif