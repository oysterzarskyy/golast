#include "../engine.hpp"
#include "../engine_api.h"
#include "../include/golast.hpp"

#include <cassert>
#include <cmath>
#include <limits>
#include <string>

namespace {

Golast::Part block(
    const std::string& id,
    float x,
    float y,
    float z,
    float scaleX,
    float scaleY,
    float scaleZ
) {
    return {
        id,
        "Test part",
        Golast::Shape::Block,
        x,
        y,
        z,
        scaleX,
        scaleY,
        scaleZ,
        "#65aadd",
    };
}

void checksWorldBoundsAndPointQueries() {
    Golast::World world;
    std::string error;
    Golast::Bounds emptyBounds{};
    assert(!world.getBounds(emptyBounds));

    assert(world.addPart(block("base", 0.0f, 0.0f, 0.0f, 4.0f, 2.0f, 6.0f), error));
    Golast::Part sphere{
        "orb", "Orb", Golast::Shape::Sphere,
        5.0f, 0.0f, 0.0f, 2.0f, 2.0f, 2.0f, "#ffffff",
    };
    assert(world.addPart(sphere, error));

    Golast::Bounds bounds{};
    assert(world.getBounds(bounds));
    assert(bounds.minX == -2.0f && bounds.maxX == 6.0f);
    assert(bounds.minY == -1.0f && bounds.maxY == 1.0f);
    assert(bounds.minZ == -3.0f && bounds.maxZ == 3.0f);
    assert(world.containsPoint(1.9f, 0.0f, 0.0f));
    assert(world.containsPoint(5.0f, 0.0f, 0.0f));
    assert(!world.containsPoint(3.0f, 0.0f, 0.0f));
    assert(!world.containsPoint(std::numeric_limits<float>::infinity(), 0.0f, 0.0f));
}

void rejectsInvalidAndDuplicateParts() {
    Golast::World world;
    std::string error;
    assert(!world.addPart(block("bad id", 0.0f, 0.0f, 0.0f, 1.0f, 1.0f, 1.0f), error));
    assert(!error.empty());
    assert(!world.addPart(block("oversized", 0.0f, 0.0f, 0.0f, 25.0f, 1.0f, 1.0f), error));
    assert(world.addPart(block("same", 0.0f, 0.0f, 0.0f, 1.0f, 1.0f, 1.0f), error));
    assert(!world.addPart(block("same", 2.0f, 0.0f, 0.0f, 1.0f, 1.0f, 1.0f), error));
}

void validatesAndStoresPbrMaterialValues() {
    Golast::World world;
    std::string error;
    auto materialPart = block("pbr-part", 0.0f, 0.0f, 0.0f, 1.0f, 1.0f, 1.0f);
    materialPart.roughness = 0.15f;
    materialPart.metalness = 0.8f;
    materialPart.clearcoat = 0.6f;
    assert(world.addPart(materialPart, error));
    assert(world.parts()[0].roughness == 0.15f);
    assert(world.parts()[0].metalness == 0.8f);
    assert(world.parts()[0].clearcoat == 0.6f);

    materialPart.id = "invalid-pbr";
    materialPart.roughness = 1.01f;
    assert(!world.addPart(materialPart, error));
    assert(error == "Part PBR values must be between 0 and 1.");
}

void cApiExposesTheNativeWorld() {
    GolastEngine* engine = golast_engine_create();
    assert(engine != nullptr);

    const GolastPartInput part{
        "bridge-part",
        "Bridge part",
        "block",
        1.0f,
        2.0f,
        3.0f,
        2.0f,
        4.0f,
        6.0f,
        "#65aadd",
    };
    char error[128]{};
    assert(golast_engine_add_part(engine, &part, error, sizeof(error)) == 1);
    assert(golast_engine_part_count(engine) == 1);
    assert(golast_engine_contains_point(engine, 1.0f, 2.0f, 3.0f) == 1);

    GolastBounds bounds{};
    assert(golast_engine_get_bounds(engine, &bounds) == 1);
    assert(bounds.min_x == 0.0f && bounds.max_x == 2.0f);
    assert(bounds.min_y == 0.0f && bounds.max_y == 4.0f);
    assert(bounds.min_z == 0.0f && bounds.max_z == 6.0f);
    const GolastPartInput materialPart{
        "bridge-material",
        "Bridge material",
        "block",
        1.0f,
        2.0f,
        3.0f,
        2.0f,
        4.0f,
        6.0f,
        "#65aadd",
    };
    assert(golast_engine_add_part_material(
        engine,
        &materialPart,
        0.2f,
        0.7f,
        0.4f,
        error,
        sizeof(error)
    ) == 1);
    assert(golast_engine_part_count(engine) == 2);
    golast_engine_destroy(engine);
}

void golastApiExposesStudioDetails() {
    assert(golast_api_version() == 1);

    GolastPartSizeRule blockRule{};
    assert(golast_get_part_size_rule("Block", &blockRule) == 1);
    assert(blockRule.default_size[0] == 4.0f);
    assert(blockRule.default_size[1] == 1.0f);
    assert(blockRule.default_size[2] == 2.0f);
    assert(blockRule.scaling_rules != nullptr);
    assert(golast_get_part_size_rule("Unknown", &blockRule) == 0);
    assert(golast_get_part_size_rule(nullptr, &blockRule) == 0);

    GolastRGBColor brightBlue{};
    assert(golast_get_color_rgb("BrightBlue", &brightBlue) == 1);
    assert(brightBlue.r == 13 && brightBlue.g == 105 && brightBlue.b == 172);
    assert(golast_get_color_rgb("Unknown", &brightBlue) == 0);

    const Golast::PartSizeRule* cppRule = Golast::findPartSizeRule("Sphere");
    const Golast::Color3RGB* cppColor = Golast::findColor("White");
    assert(cppRule != nullptr && cppRule->defaultSize[0] == 4.0f);
    assert(cppColor != nullptr && cppColor->r == 248);
    assert(Golast::findPartSizeRule("Unknown") == nullptr);
    assert(Golast::findColor("Unknown") == nullptr);
}

} // namespace

int main() {
    checksWorldBoundsAndPointQueries();
    rejectsInvalidAndDuplicateParts();
    validatesAndStoresPbrMaterialValues();
    cApiExposesTheNativeWorld();
    golastApiExposesStudioDetails();
}
