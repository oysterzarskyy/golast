/*

LICENSED WITH GNU GPLV3

Credits to https://github.com/oysterzarskyy:

Golast, LLC., hereby disclaims all copyright interest in the program “Golast” (which is a inspiration of Roblox, inc. made by David Baszucki) written by oysterzarskyy/T. Cawley.

signature of T. Cawley 5th December 2026, first day of building was 4th of December.
T. Cawley, Founder of Golast, LLC. and its Programs, goplauncher, and Golast itself.

*/
// KEEP CREDITS FOR ALL MAIN FILES, AND ALL OTHER FILES, DO NOT REMOVE CREDITS.
// note from golast's founder, T. Cawley, if you remove credits, you are violating the license (GNU General Public License v3), this isnt a legal advisory.

#include "engine.hpp"

#include <algorithm>
#include <cmath>
#include <string>

namespace Golast {
namespace {

bool isValidId(const std::string& id) {
    if (id.empty() || id.size() > 64) {
        return false;
    }

    return std::all_of(id.begin(), id.end(), [](unsigned char character) {
        return (character >= 'a' && character <= 'z')
            || (character >= 'A' && character <= 'Z')
            || (character >= '0' && character <= '9')
            || character == '_' || character == '-';
    });
}

bool isValidColor(const std::string& color) {
    if (color.size() != 7 || color.front() != '#') {
        return false;
    }

    return std::all_of(color.begin() + 1, color.end(), [](unsigned char character) {
        return (character >= '0' && character <= '9')
            || (character >= 'a' && character <= 'f')
            || (character >= 'A' && character <= 'F');
    });
}

bool isWithin(float value, float minimum, float maximum) {
    return std::isfinite(value) && value >= minimum && value <= maximum;
}

} // namespace

bool World::addPart(const Part& part, std::string& error) {
    if (parts_.size() >= MaxParts) {
        error = "A world cannot contain more than 100 parts.";
        return false;
    }
    if (!isValidId(part.id)) {
        error = "Part IDs must contain 1 to 64 ASCII letters, digits, underscores, or hyphens.";
        return false;
    }
    if (std::any_of(parts_.begin(), parts_.end(), [&part](const Part& existing) {
            return existing.id == part.id;
        })) {
        error = "Part IDs must be unique.";
        return false;
    }
    if (part.name.empty() || part.name.size() > 40) {
        error = "Part names must contain 1 to 40 characters.";
        return false;
    }
    if (part.shape != Shape::Block && part.shape != Shape::Sphere) {
        error = "Part shape must be block or sphere.";
        return false;
    }
    if (!isWithin(part.x, -100.0f, 100.0f)
        || !isWithin(part.y, -100.0f, 100.0f)
        || !isWithin(part.z, -100.0f, 100.0f)) {
        error = "Part position must be between -100 and 100 on each axis.";
        return false;
    }
    if (!isWithin(part.scaleX, 0.25f, 24.0f)
        || !isWithin(part.scaleY, 0.25f, 24.0f)
        || !isWithin(part.scaleZ, 0.25f, 24.0f)) {
        error = "Part scale must be between 0.25 and 24 on each axis.";
        return false;
    }
    if (!isValidColor(part.color)) {
        error = "Part color must be a six-digit hexadecimal color.";
        return false;
    }
    if (!isWithin(part.roughness, 0.0f, 1.0f)
        || !isWithin(part.metalness, 0.0f, 1.0f)
        || !isWithin(part.clearcoat, 0.0f, 1.0f)) {
        error = "Part PBR values must be between 0 and 1.";
        return false;
    }

    parts_.push_back(part);
    return true;
}

bool World::getBounds(Bounds& bounds) const {
    if (parts_.empty()) {
        return false;
    }

    const Part& first = parts_.front();
    bounds = {
        first.x - first.scaleX * 0.5f,
        first.y - first.scaleY * 0.5f,
        first.z - first.scaleZ * 0.5f,
        first.x + first.scaleX * 0.5f,
        first.y + first.scaleY * 0.5f,
        first.z + first.scaleZ * 0.5f,
    };

    for (const Part& part : parts_) {
        bounds.minX = std::min(bounds.minX, part.x - part.scaleX * 0.5f);
        bounds.minY = std::min(bounds.minY, part.y - part.scaleY * 0.5f);
        bounds.minZ = std::min(bounds.minZ, part.z - part.scaleZ * 0.5f);
        bounds.maxX = std::max(bounds.maxX, part.x + part.scaleX * 0.5f);
        bounds.maxY = std::max(bounds.maxY, part.y + part.scaleY * 0.5f);
        bounds.maxZ = std::max(bounds.maxZ, part.z + part.scaleZ * 0.5f);
    }

    return true;
}

bool World::containsPoint(float x, float y, float z) const {
    if (!std::isfinite(x) || !std::isfinite(y) || !std::isfinite(z)) {
        return false;
    }

    for (const Part& part : parts_) {
        const float dx = (x - part.x) / (part.scaleX * 0.5f);
        const float dy = (y - part.y) / (part.scaleY * 0.5f);
        const float dz = (z - part.z) / (part.scaleZ * 0.5f);

        if (part.shape == Shape::Sphere) {
            if (dx * dx + dy * dy + dz * dz <= 1.0f) {
                return true;
            }
        } else if (std::abs(dx) <= 1.0f && std::abs(dy) <= 1.0f && std::abs(dz) <= 1.0f) {
            return true;
        }
    }

    return false;
}

} // namespace Golast
