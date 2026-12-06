cmake_minimum_required(VERSION 3.20)
project(GolastNative LANGUAGES C CXX)

include(FetchContent)
find_package(Threads REQUIRED)

set(GOLAST_VENDOR_DIR "${CMAKE_CURRENT_SOURCE_DIR}/../golast-deps/vendors")
function(golast_use_local_dependency dependency_name source_dir required_file)
    if(EXISTS "${source_dir}/${required_file}")
        set(FETCHCONTENT_SOURCE_DIR_${dependency_name} "${source_dir}" CACHE PATH
            "Use the checked-in ${dependency_name} source snapshot" FORCE)
    endif()
endfunction()

golast_use_local_dependency(LUAU "${GOLAST_VENDOR_DIR}/luau" "CMakeLists.txt")
golast_use_local_dependency(RAYLIB "${GOLAST_VENDOR_DIR}/raylib" "CMakeLists.txt")
golast_use_local_dependency(IMGUI "${GOLAST_VENDOR_DIR}/imgui" "imgui.cpp")
golast_use_local_dependency(RLIMGUI "${GOLAST_VENDOR_DIR}/rlImGui" "rlImGui.cpp")
golast_use_local_dependency(NLOHMANN_JSON "${GOLAST_VENDOR_DIR}/nlohmann_json" "CMakeLists.txt")
golast_use_local_dependency(CPP_HTTPLIB "${GOLAST_VENDOR_DIR}/cpp-httplib" "httplib.h")

set(CMAKE_EXPORT_COMPILE_COMMANDS ON)
set(CMAKE_C_STANDARD 99)
set(CMAKE_C_STANDARD_REQUIRED ON)
set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)
set(CMAKE_POSITION_INDEPENDENT_CODE ON)

set(GOA_LUA_SOURCE_DIR "${GOLAST_VENDOR_DIR}/lua_5.5.1/src")
if(NOT EXISTS "${GOA_LUA_SOURCE_DIR}/lua.h")
    set(GOA_LUA_SOURCE_DIR "${CMAKE_CURRENT_SOURCE_DIR}/../vendors/lua_5.5.1/src")
endif()
if(NOT EXISTS "${GOA_LUA_SOURCE_DIR}/lua.h")
    message(FATAL_ERROR "Lua 5.5.1 sources are required in golast-deps/vendors or vendors/")
endif()

set(GOLAST_ASM_API_SOURCE)
if(MINGW)
    enable_language(ASM)
    set(GOLAST_ASM_API_SOURCE "${CMAKE_CURRENT_SOURCE_DIR}/../asm/api.asm")
    set_source_files_properties("${GOLAST_ASM_API_SOURCE}" PROPERTIES
        LANGUAGE ASM
        COMPILE_FLAGS "-x assembler-with-cpp"
    )
endif()

set(LUAU_BUILD_CLI OFF CACHE BOOL "" FORCE)
set(LUAU_BUILD_TESTS OFF CACHE BOOL "" FORCE)
set(LUAU_BUILD_WEB OFF CACHE BOOL "" FORCE)
set(LUAU_BUILD_SHARED OFF CACHE BOOL "" FORCE)
set(BUILD_EXAMPLES OFF CACHE BOOL "" FORCE)
set(BUILD_GAMES OFF CACHE BOOL "" FORCE)
set(BUILD_SHARED_LIBS OFF CACHE BOOL "" FORCE)

FetchContent_Declare(
    luau
    GIT_REPOSITORY https://github.com/luau-lang/luau.git
    GIT_TAG 5d0e79e61d11ac01888802afabf2476d4e18a0f4
    GIT_SHALLOW FALSE
)
FetchContent_MakeAvailable(luau)

FetchContent_Declare(
    raylib
    GIT_REPOSITORY https://github.com/raysan5/raylib.git
    GIT_TAG 5.5
    GIT_SHALLOW TRUE
)
FetchContent_MakeAvailable(raylib)

FetchContent_Declare(
    imgui
    GIT_REPOSITORY https://github.com/ocornut/imgui.git
    GIT_TAG v1.91.8
    GIT_SHALLOW TRUE
)
FetchContent_GetProperties(imgui)
if(NOT imgui_POPULATED)
    FetchContent_Populate(imgui)
endif()

FetchContent_Declare(
    rlimgui
    GIT_REPOSITORY https://github.com/raylib-extras/rlImGui.git
    GIT_TAG 5c17e70e98ae9f50ca94bdcad0e3b3536b46a203
    GIT_SHALLOW FALSE
)
FetchContent_GetProperties(rlimgui)
if(NOT rlimgui_POPULATED)
    FetchContent_Populate(rlimgui)
endif()

set(JSON_BuildTests OFF CACHE BOOL "" FORCE)
FetchContent_Declare(
    nlohmann_json
    GIT_REPOSITORY https://github.com/nlohmann/json.git
    GIT_TAG v3.11.3
    GIT_SHALLOW TRUE
)
FetchContent_MakeAvailable(nlohmann_json)

FetchContent_Declare(
    cpp_httplib
    GIT_REPOSITORY https://github.com/yhirose/cpp-httplib.git
    GIT_TAG v0.18.3
    GIT_SHALLOW TRUE
)
FetchContent_GetProperties(cpp_httplib)
if(NOT cpp_httplib_POPULATED)
    FetchContent_Populate(cpp_httplib)
endif()
add_library(cpp_httplib INTERFACE)
target_include_directories(cpp_httplib INTERFACE "${cpp_httplib_SOURCE_DIR}")

add_library(golast_imgui STATIC
    "${imgui_SOURCE_DIR}/imgui.cpp"
    "${imgui_SOURCE_DIR}/imgui_draw.cpp"
    "${imgui_SOURCE_DIR}/imgui_tables.cpp"
    "${imgui_SOURCE_DIR}/imgui_widgets.cpp"
)
target_include_directories(golast_imgui PUBLIC "${imgui_SOURCE_DIR}")

add_library(rlImGui STATIC "${rlimgui_SOURCE_DIR}/rlImGui.cpp")
target_compile_definitions(rlImGui PRIVATE NO_FONT_AWESOME)
target_include_directories(rlImGui
    PUBLIC
        "${rlimgui_SOURCE_DIR}"
        "${imgui_SOURCE_DIR}"
)
target_link_libraries(rlImGui PUBLIC raylib golast_imgui)

file(GLOB GOA_LUA55_SOURCES CONFIGURE_DEPENDS "${GOA_LUA_SOURCE_DIR}/*.c")
list(REMOVE_ITEM
    GOA_LUA55_SOURCES
    "${GOA_LUA_SOURCE_DIR}/lua.c"
    "${GOA_LUA_SOURCE_DIR}/luac.c"
)

add_library(goa_lua55_objects OBJECT
    ${GOA_LUA55_SOURCES}
    goa_lua55_backend.cpp
)
target_include_directories(goa_lua55_objects PRIVATE "${GOA_LUA_SOURCE_DIR}")
# Lua 5.5 and Luau both define lua_ident; keep Lua's copy namespaced.
target_compile_definitions(goa_lua55_objects PRIVATE lua_ident=goa_lua55_ident)
if(APPLE)
    target_compile_definitions(goa_lua55_objects PRIVATE LUA_USE_MACOSX)
elseif(UNIX)
    target_compile_definitions(goa_lua55_objects PRIVATE LUA_USE_LINUX)
endif()

add_library(goa_luau_objects OBJECT goa_luau_backend.cpp)
target_link_libraries(goa_luau_objects PRIVATE Luau.VM Luau.Compiler)
set_target_properties(goa_luau_objects PROPERTIES POSITION_INDEPENDENT_CODE ON)

add_library(goa STATIC
    goa_api.cpp
    $<TARGET_OBJECTS:goa_lua55_objects>
    $<TARGET_OBJECTS:goa_luau_objects>
)
target_include_directories(goa
    PUBLIC
        "${CMAKE_CURRENT_SOURCE_DIR}"
        "${GOA_LUA_SOURCE_DIR}"
        "${CMAKE_CURRENT_SOURCE_DIR}/../golast-deps/include"
)
target_link_libraries(goa
    PUBLIC
        Luau.Compiler
        Luau.VM
        Threads::Threads
        ${CMAKE_DL_LIBS}
)
if(NOT WIN32)
    target_link_libraries(goa PUBLIC m)
endif()
set_target_properties(goa PROPERTIES
    OUTPUT_NAME "goa"
    ARCHIVE_OUTPUT_DIRECTORY "${CMAKE_BINARY_DIR}/lib/$<CONFIG>"
    POSITION_INDEPENDENT_CODE ON
)
set_target_properties(Luau.VM Luau.Compiler PROPERTIES
    ARCHIVE_OUTPUT_DIRECTORY "${CMAKE_BINARY_DIR}/lib/$<CONFIG>"
)

set(GOLAST_ENGINE_PUBLIC_HEADERS
    engine_api.h
    engine.hpp
    include/studioDetails.hpp
    include/golast.h
    include/golast.hpp
)

add_library(GolastEngine SHARED
    main.cpp
    engine_api.cpp
    golast_api.cpp
    ${GOLAST_ASM_API_SOURCE}
    ${GOLAST_ENGINE_PUBLIC_HEADERS}
)
target_compile_definitions(GolastEngine PRIVATE GOLAST_ENGINE_BUILD)
if(MINGW)
    target_compile_definitions(GolastEngine PRIVATE GOLAST_ASM_API_AVAILABLE)
endif()
target_include_directories(GolastEngine
    PUBLIC
        "${CMAKE_CURRENT_SOURCE_DIR}"
        "${CMAKE_CURRENT_SOURCE_DIR}/include"
)
target_link_libraries(GolastEngine PRIVATE goa)
set_target_properties(GolastEngine PROPERTIES
    OUTPUT_NAME "GolastEngine"
    PREFIX ""
    RUNTIME_OUTPUT_DIRECTORY "${CMAKE_BINARY_DIR}/bin/$<CONFIG>"
    LIBRARY_OUTPUT_DIRECTORY "${CMAKE_BINARY_DIR}/bin/$<CONFIG>"
)

add_library(GolastSecurity SHARED security_api.cpp)
target_compile_definitions(GolastSecurity PRIVATE GOLAST_SECURITY_BUILD)
target_include_directories(GolastSecurity PUBLIC "${CMAKE_CURRENT_SOURCE_DIR}")
set_target_properties(GolastSecurity PROPERTIES
    OUTPUT_NAME "GolastSecurity"
    PREFIX ""
    RUNTIME_OUTPUT_DIRECTORY "${CMAKE_BINARY_DIR}/bin/$<CONFIG>"
    LIBRARY_OUTPUT_DIRECTORY "${CMAKE_BINARY_DIR}/bin/$<CONFIG>"
)
if(WIN32)
    target_link_libraries(GolastSecurity PRIVATE wintrust crypt32)
endif()

add_library(GolastLuau SHARED luau_api.cpp)
target_compile_definitions(GolastLuau PRIVATE GOLAST_LUAU_BUILD)
target_include_directories(GolastLuau PRIVATE "${CMAKE_CURRENT_SOURCE_DIR}")
target_link_libraries(GolastLuau PRIVATE goa)
set_target_properties(GolastLuau PROPERTIES
    OUTPUT_NAME "GolastLuau"
    PREFIX ""
    RUNTIME_OUTPUT_DIRECTORY "${CMAKE_BINARY_DIR}/bin/$<CONFIG>"
    LIBRARY_OUTPUT_DIRECTORY "${CMAKE_BINARY_DIR}/bin/$<CONFIG>"
)

add_executable(GolastStudio
    studio_main.cpp
    studio_ui.cpp
    studio_ai.cpp
)
target_include_directories(GolastStudio PRIVATE
    "${CMAKE_CURRENT_SOURCE_DIR}"
    "${rlimgui_SOURCE_DIR}"
    "${imgui_SOURCE_DIR}"
)
target_link_libraries(GolastStudio PRIVATE
    goa
    raylib
    rlImGui
    nlohmann_json::nlohmann_json
    cpp_httplib
)
if(WIN32)
    target_link_libraries(GolastStudio PRIVATE ws2_32)
endif()
set_target_properties(GolastStudio PROPERTIES
    OUTPUT_NAME "GolastStudio"
    RUNTIME_OUTPUT_DIRECTORY "${CMAKE_BINARY_DIR}/bin/$<CONFIG>"
)

add_executable(GoaRunner "${CMAKE_CURRENT_SOURCE_DIR}/../goa/main.cpp")
target_link_libraries(GoaRunner PRIVATE goa)
set_target_properties(GoaRunner PROPERTIES
    OUTPUT_NAME "GoaRunner"
    RUNTIME_OUTPUT_DIRECTORY "${CMAKE_BINARY_DIR}/bin/$<CONFIG>"
)

install(TARGETS goa Luau.VM Luau.Compiler Luau.Ast Luau.Bytecode Luau.Common
    ARCHIVE DESTINATION engine
    LIBRARY DESTINATION engine
    RUNTIME DESTINATION engine
)
install(TARGETS GolastEngine GolastSecurity GolastLuau
    RUNTIME DESTINATION engine
    LIBRARY DESTINATION engine
    ARCHIVE DESTINATION engine
)
install(TARGETS GolastStudio RUNTIME DESTINATION studio)
install(TARGETS GoaRunner RUNTIME DESTINATION bin)
install(FILES engine_api.h engine.hpp DESTINATION engine/include)
install(FILES goa_api.h DESTINATION engine/include)
install(FILES
    "${CMAKE_CURRENT_SOURCE_DIR}/../golast-deps/include/golast/deps_version.h"
    DESTINATION engine/include/golast
)
install(FILES
    include/studioDetails.hpp
    include/golast.h
    include/golast.hpp
    DESTINATION engine/include
)

include(CTest)
if(BUILD_TESTING)
    add_executable(GoaSmoke goa_smoke.cpp)
    target_link_libraries(GoaSmoke PRIVATE goa)
    set_target_properties(GoaSmoke PROPERTIES
        RUNTIME_OUTPUT_DIRECTORY "${CMAKE_BINARY_DIR}/bin/$<CONFIG>"
    )
    add_test(NAME GoaSmoke COMMAND GoaSmoke)

    add_test(NAME GolastStudioSmoke COMMAND GolastStudio --smoke-test)

    add_executable(GolastEngineTests
        main.cpp
        engine_api.cpp
        golast_api.cpp
        ${GOLAST_ASM_API_SOURCE}
        engine_tests/engine_test.cpp
        ${GOLAST_ENGINE_PUBLIC_HEADERS}
    )
    target_compile_definitions(GolastEngineTests PRIVATE GOLAST_ENGINE_BUILD)
    if(MINGW)
        target_compile_definitions(GolastEngineTests PRIVATE GOLAST_ASM_API_AVAILABLE)
    endif()
    target_include_directories(GolastEngineTests PRIVATE
        "${CMAKE_CURRENT_SOURCE_DIR}"
        "${CMAKE_CURRENT_SOURCE_DIR}/include"
    )
    add_test(NAME GolastEngineTests COMMAND GolastEngineTests)
endif()
