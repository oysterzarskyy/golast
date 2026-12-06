#ifndef GOLAST_ENGINE_HPP
#define GOLAST_ENGINE_HPP

#include <cstddef>
#include <string>
#include <vector>

namespace Golast {

enum class Shape {
    Block,
    Sphere,
};

struct Part {
    std::string id;
    std::string name;
    Shape shape;
    float x;
    float y;
    float z;
    float scaleX;
    float scaleY;
    float scaleZ;
    std::string color;
    float roughness{0.72f};
    float metalness{0.0f};
    float clearcoat{0.0f};
};

struct Bounds {
    float minX;
    float minY;
    float minZ;
    float maxX;
    float maxY;
    float maxZ;
};

class World {
public:
    static constexpr std::size_t MaxParts = 100;

    bool addPart(const Part& part, std::string& error);
    bool getBounds(Bounds& bounds) const;
    bool containsPoint(float x, float y, float z) const;
    const std::vector<Part>& parts() const noexcept { return parts_; }

private:
    std::vector<Part> parts_;
};

} // namespace Golast

#endif
