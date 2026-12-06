#ifdef _WIN32
#ifdef _WIN64
#define GOLAST_ASM_API_SYMBOL golast_asm_api_version
#else
#define GOLAST_ASM_API_SYMBOL _golast_asm_api_version
#endif
#else
#define GOLAST_ASM_API_SYMBOL golast_asm_api_version
#endif

    .intel_syntax noprefix
    .text
    .globl GOLAST_ASM_API_SYMBOL
GOLAST_ASM_API_SYMBOL:
    mov eax, 1
    ret
