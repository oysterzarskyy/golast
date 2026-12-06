#ifndef GOLAST_SECURITY_API_H
#define GOLAST_SECURITY_API_H

#if defined(_WIN32)
#if defined(GOLAST_SECURITY_BUILD)
#define GOLAST_SECURITY_API __declspec(dllexport)
#else
#define GOLAST_SECURITY_API __declspec(dllimport)
#endif
#else
#define GOLAST_SECURITY_API __attribute__((visibility("default")))
#endif

#ifdef __cplusplus
extern "C" {
#endif

typedef enum GolastComponent {
    GOLAST_COMPONENT_ENGINE = 1,
    GOLAST_COMPONENT_LUAU = 2,
} GolastComponent;

GOLAST_SECURITY_API long golast_security_verify_signature(
    const wchar_t* file_path,
    GolastComponent component,
    const char* expected_signer_sha256
);

#ifdef __cplusplus
}
#endif

#endif
