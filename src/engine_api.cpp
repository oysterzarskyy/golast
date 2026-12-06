#include "engine_api.h"

#include "engine.hpp"

#include <algorithm>
#include <cstring>
#include <new>
#include <stdexcept>
#include <string>

struct GolastEngine {
    Golast::World world;
};

namespace {

void writeError(char* destination, size_t capacity, const std::string& message) {
    if (destination == nullptr || capacity == 0) {
        return;
    }

    const size_t copyLength = std::min(capacity - 1, message.size());
    std::memcpy(destination, message.data(), copyLength);
    destination[copyLength] = '\0';
}

bool hasRequiredStrings(const GolastPartInput& part) {
    return part.id != nullptr && part.name != nullptr
        && part.shape != nullptr && part.color != nullptr;
}

} // namespace

extern "C" GolastEngine* golast_engine_create(void) {
    return new (std::nothrow) GolastEngine();
}

extern "C" void golast_engine_destroy(GolastEngine* engine) {
    delete engine;
}

extern "C" int golast_engine_add_part_material(
    GolastEngine* engine,
    const GolastPartInput* input,
    float roughness,
    float metalness,
    float clearcoat,
    char* errorMessage,
    size_t errorCapacity
) {
    if (engine == nullptr || input == nullptr || !hasRequiredStrings(*input)) {
        writeError(errorMessage, errorCapacity, "Engine and part fields are required.");
        return 0;
    }

    try {
        Golast::Shape shape;
        const std::string shapeName(input->shape);
        if (shapeName == "block") {
            shape = Golast::Shape::Block;
        } else if (shapeName == "sphere") {
            shape = Golast::Shape::Sphere;
        } else {
            writeError(errorMessage, errorCapacity, "Part shape must be block or sphere.");
            return 0;
        }

        const Golast::Part part{
            input->id,
            input->name,
            shape,
            input->x,
            input->y,
            input->z,
            input->scale_x,
            input->scale_y,
            input->scale_z,
            input->color,
            roughness,
            metalness,
            clearcoat,
        };
        std::string error;
        if (!engine->world.addPart(part, error)) {
            writeError(errorMessage, errorCapacity, error);
            return 0;
        }
        return 1;
    } catch (const std::exception& error) {
        writeError(errorMessage, errorCapacity, error.what());
        return 0;
    }
}

extern "C" int golast_engine_add_part(
    GolastEngine* engine,
    const GolastPartInput* input,
    char* errorMessage,
    size_t errorCapacity
) {
    return golast_engine_add_part_material(
        engine,
        input,
        0.72f,
        0.0f,
        0.0f,
        errorMessage,
        errorCapacity
    );
}

extern "C" size_t golast_engine_part_count(const GolastEngine* engine) {
    return engine == nullptr ? 0 : engine->world.parts().size();
}

extern "C" int golast_engine_get_bounds(const GolastEngine* engine, GolastBounds* bounds) {
    if (engine == nullptr || bounds == nullptr) {
        return 0;
    }

    Golast::Bounds worldBounds{};
    if (!engine->world.getBounds(worldBounds)) {
        return 0;
    }

    *bounds = {
        worldBounds.minX,
        worldBounds.minY,
        worldBounds.minZ,
        worldBounds.maxX,
        worldBounds.maxY,
        worldBounds.maxZ,
    };
    return 1;
}

extern "C" int golast_engine_contains_point(
    const GolastEngine* engine,
    float x,
    float y,
    float z
) {
    if (engine == nullptr) {
        return 0;
    }
    return engine->world.containsPoint(x, y, z) ? 1 : 0;
}
