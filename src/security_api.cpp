#include "security_api.h"

#include <algorithm>
#include <cctype>
#include <cstddef>
#include <filesystem>
#include <string>
#include <vector>

#ifdef _WIN32
#include <windows.h>
#include <wincrypt.h>
#include <softpub.h>
#include <wintrust.h>
#endif

namespace {

const wchar_t* expectedFileName(GolastComponent component) {
    switch (component) {
    case GOLAST_COMPONENT_ENGINE:
        return L"GolastEngine.dll";
    case GOLAST_COMPONENT_LUAU:
        return L"GolastLuau.dll";
    default:
        return nullptr;
    }
}

bool isSha256Fingerprint(const char* fingerprint) {
    if (fingerprint == nullptr) {
        return false;
    }

    size_t length = 0;
    while (length <= 64 && fingerprint[length] != '\0') ++length;
    if (length != 64) return false;

    for (size_t index = 0; index < 64; ++index) {
        const char value = fingerprint[index];
        if (!((value >= '0' && value <= '9')
            || (value >= 'a' && value <= 'f')
            || (value >= 'A' && value <= 'F'))) {
            return false;
        }
    }
    return true;
}

#ifdef _WIN32
bool signerMatchesSha256(
    const wchar_t* filePath,
    const char* expectedFingerprint
) {
    HCERTSTORE certificateStore = nullptr;
    HCRYPTMSG message = nullptr;
    DWORD encoding = 0;
    DWORD contentType = 0;
    DWORD formatType = 0;
    if (!CryptQueryObject(
            CERT_QUERY_OBJECT_FILE,
            filePath,
            CERT_QUERY_CONTENT_FLAG_PKCS7_SIGNED_EMBED,
            CERT_QUERY_FORMAT_FLAG_BINARY,
            0,
            &encoding,
            &contentType,
            &formatType,
            &certificateStore,
            &message,
            nullptr)) {
        return false;
    }

    DWORD signerInfoSize = 0;
    bool matches = false;
    if (CryptMsgGetParam(message, CMSG_SIGNER_INFO_PARAM, 0, nullptr, &signerInfoSize)) {
        std::vector<BYTE> signerInfoBuffer(signerInfoSize);
        auto* signerInfo = reinterpret_cast<CMSG_SIGNER_INFO*>(signerInfoBuffer.data());
        if (CryptMsgGetParam(message, CMSG_SIGNER_INFO_PARAM, 0, signerInfo, &signerInfoSize)) {
            CERT_INFO certificateInfo{};
            certificateInfo.Issuer = signerInfo->Issuer;
            certificateInfo.SerialNumber = signerInfo->SerialNumber;
            PCCERT_CONTEXT certificate = CertFindCertificateInStore(
                certificateStore,
                encoding | PKCS_7_ASN_ENCODING,
                0,
                CERT_FIND_SUBJECT_CERT,
                &certificateInfo,
                nullptr
            );
            if (certificate != nullptr) {
                BYTE hash[32]{};
                DWORD hashSize = sizeof(hash);
                if (CertGetCertificateContextProperty(
                        certificate,
                        CERT_SHA256_HASH_PROP_ID,
                        hash,
                        &hashSize)
                    && hashSize == sizeof(hash)) {
                    static constexpr char Hex[] = "0123456789abcdef";
                    std::string fingerprint;
                    fingerprint.reserve(64);
                    for (BYTE value : hash) {
                        fingerprint.push_back(Hex[value >> 4]);
                        fingerprint.push_back(Hex[value & 0x0f]);
                    }

                    std::string expected(expectedFingerprint, 64);
                    std::transform(expected.begin(), expected.end(), expected.begin(), [](unsigned char value) {
                        return static_cast<char>(std::tolower(value));
                    });
                    matches = fingerprint == expected;
                }
                CertFreeCertificateContext(certificate);
            }
        }
    }

    CryptMsgClose(message);
    CertCloseStore(certificateStore, 0);
    return matches;
}
#endif

} // namespace

extern "C" long golast_security_verify_signature(
    const wchar_t* filePath,
    GolastComponent component,
    const char* expectedSignerSha256
) {
    const wchar_t* expectedName = expectedFileName(component);
    if (filePath == nullptr || expectedName == nullptr || !isSha256Fingerprint(expectedSignerSha256)) {
        return -1;
    }

    try {
        const std::filesystem::path path(filePath);
        if (path.filename().wstring() != expectedName) {
            return -1;
        }

#ifdef _WIN32
        WINTRUST_FILE_INFO fileInfo{};
        fileInfo.cbStruct = sizeof(fileInfo);
        fileInfo.pcwszFilePath = path.c_str();

        WINTRUST_DATA trustData{};
        trustData.cbStruct = sizeof(trustData);
        trustData.dwUIChoice = WTD_UI_NONE;
        trustData.fdwRevocationChecks = WTD_REVOKE_WHOLECHAIN;
        trustData.dwUnionChoice = WTD_CHOICE_FILE;
        trustData.pFile = &fileInfo;
        trustData.dwStateAction = WTD_STATEACTION_VERIFY;

        GUID policy = WINTRUST_ACTION_GENERIC_VERIFY_V2;
        const LONG result = WinVerifyTrust(nullptr, &policy, &trustData);

        trustData.dwStateAction = WTD_STATEACTION_CLOSE;
        WinVerifyTrust(nullptr, &policy, &trustData);
        if (result != ERROR_SUCCESS) return result;
        return signerMatchesSha256(path.c_str(), expectedSignerSha256) ? 0 : -3;
#else
        return -2;
#endif
    } catch (...) {
        return -1;
    }
}
