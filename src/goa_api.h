#ifndef GOLAST_GOA_API_H
#define GOLAST_GOA_API_H

#include <stddef.h>
#include <golast/deps_version.h>

#ifdef __cplusplus
extern "C" {
#endif

typedef enum GoaDialect {
    GOA_DIALECT_LUA55 = 1,
    GOA_DIALECT_LUAU = 2
} GoaDialect;

typedef struct GoaVM GoaVM;

unsigned int goa_api_version(void);
GoaVM* goa_vm_create(GoaDialect dialect);
void goa_vm_destroy(GoaVM* vm);
int goa_vm_run(
    GoaVM* vm,
    const char* source,
    size_t source_length,
    char* error_message,
    size_t error_capacity
);
int goa_vm_pop_event(
    GoaVM* vm,
    char* event_name,
    size_t event_name_capacity,
    char* payload,
    size_t payload_capacity
);

#ifdef __cplusplus
}
#endif

#endif
