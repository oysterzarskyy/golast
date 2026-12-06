#ifndef GOLAST_STUDIO_DETAILS_HPP
#define GOLAST_STUDIO_DETAILS_HPP

#include <cstdint>
#include <string>
#include <unordered_map>

namespace Golast {

    struct Color3RGB {
        std::uint8_t r;
        std::uint8_t g;
        std::uint8_t b;
    };

    // Roblox Part Size Rules struct containing default dimensions and limits
    struct PartSizeRule {
        float defaultSize[3];
        float minSize;
        float maxSize;
        std::string scalingRules;
    };

    // Official Roblox Part Sizes and Scaling Rules
    const std::unordered_map<std::string, PartSizeRule> PartRules = {
        {
            "Block", 
            { {4.0f, 1.0f, 2.0f}, 0.001f, 2048.0f, "Resizes freely along all three axes independently." }
        },
        {
            "Wedge", 
            { {4.0f, 1.0f, 2.0f}, 0.001f, 2048.0f, "Resizes freely on any axis just like a standard block." }
        },
        {
            "CornerWedge", 
            { {2.0f, 2.0f, 2.0f}, 0.001f, 2048.0f, "Resizes freely on all three axes independently." }
        },
        {
            "Sphere", 
            { {4.0f, 4.0f, 4.0f}, 0.001f, 2048.0f, "Stays locked to a uniform diameter across X, Y, and Z; scaling one axis scales all three equally." }
        },
        {
            "Cylinder", 
            { {2.0f, 4.0f, 4.0f}, 0.001f, 2048.0f, "Oriented along the X-axis (height); Y and Z stay locked together to keep the circular face round." }
        },
        {
            "Truss", 
            { {2.0f, 2.0f, 2.0f}, 2.0f, 512.0f, "Must remain 2 x 2 x n studs, where n is a multiple of 2 up to 512." }
        },
        {
            "MeshPart", 
            { {0.0f, 0.0f, 0.0f}, 0.001f, 2048.0f, "Resizes freely along any axis up to the standard 2,048 stud limit (varies by mesh asset)." }
        }
    };

    // Classic Roblox BrickColors mapped to RGB equivalents
    const std::unordered_map<std::string, Color3RGB> Colors = {
        { "White",            { 248, 248, 248 } },
        { "BrickYellow",      { 241, 225, 169 } },
        { "LightOrange",      { 235, 184, 127 } },
        { "undumRed",         { 180, 74,  75  } },
        { "MediumRed",        { 204, 0,   0   } },
        { "BrightRed",        { 196, 40,  28  } },
        { "BrightBlue",       { 13,  105, 172 } },
        { "EarthGreen",       { 35,  71,  45  } },
        { "DarkGreen",        { 40,  127, 71  } },
        { "BrightGreen",      { 75,  151, 75  } },
        { "BrightYellow",     { 245, 205, 48  } },
        { "LightYellow",      { 255, 243, 157 } },
        { "Black",            { 27,  42,  53  } },
        { "DarkGrey",         { 99,  95,  97  } },
        { "MediumStoneGrey",  { 163, 162, 165 } },
        { "LightStoneGrey",   { 226, 227, 229 } },
        { "LightBlue",        { 194, 218, 247 } },
        { "HotPink",          { 255, 102, 204 } }
    };

} // namespace Golast

#endif // GOLAST_STUDIO_DETAILS_HPP