cmake_minimum_required(VERSION 3.20)
project(GolastNative LANGUAGES C CXX)

include(FetchContent)
find_package(Threads REQUIRED)

set(CMAKE_EXPORT_COMPILE_COMMANDS ON)
set(CMAKE_C_STANDARD 99)
set(CMAKE_C_STANDARD_REQUIRED ON)
set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)
set(CMAKE_POSITION_INDEPENDENT_CODE ON)

set(GOA_LUA_SOURCE_DIR "${CMAKE_CURRENT_SOURCE_DIR}/../vendors/lua_5.5.1/src")
if(NOT EXISTS "${GOA_LUA_SOURCE_DIR}/lua.h")
    message(FATAL_ERROR "Lua 5.5.1 sources are required at ${GOA_LUA_SOURCE_DIR}")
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

FetchContent_Declare(
    luau
    GIT_REPOSITORY https://github.com/luau-lang/luau.git
    GIT_TAG 5d0e79e61d11ac01888802afabf2476d4e18a0f4
    GIT_SHALLOW FALSE
)
FetchContent_MakeAvailable(luau)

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
install(FILES engine_api.h engine.hpp DESTINATION engine/include)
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
