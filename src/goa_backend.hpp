#ifndef GOLAST_GOA_BACKEND_HPP
#define GOLAST_GOA_BACKEND_HPP

#include <cstddef>

void* goa_lua55_create();
void goa_lua55_destroy(void* backend);
int goa_lua55_run(
    void* backend,
    const char* source,
    size_t sourceLength,
    char* errorMessage,
    size_t errorCapacity
);
int goa_lua55_pop_event(
    void* backend,
    char* eventName,
    size_t eventNameCapacity,
    char* payload,
    size_t payloadCapacity
);

void* goa_luau_create();
void goa_luau_destroy(void* backend);
int goa_luau_run(
    void* backend,
    const char* source,
    size_t sourceLength,
    char* errorMessage,
    size_t errorCapacity
);
int goa_luau_pop_event(
    void* backend,
    char* eventName,
    size_t eventNameCapacity,
    char* payload,
    size_t payloadCapacity
);

#endif
