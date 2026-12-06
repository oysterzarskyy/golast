#include "studio_ai.hpp"

#include "httplib.h"
#include "nlohmann/json.hpp"

#include <chrono>
#include <cstdlib>
#include <exception>

namespace {

using nlohmann::json;

std::string environmentValue(const char* name, const char* fallback) {
    const char* value = std::getenv(name);
    return value == nullptr || value[0] == '\0' ? fallback : value;
}

bool validLocalEndpoint(const std::string& endpoint) {
    constexpr char prefix[] = "http://";
    if (endpoint.compare(0, sizeof(prefix) - 1, prefix) != 0) return false;
    const std::string authority = endpoint.substr(sizeof(prefix) - 1);
    if (authority.empty() || authority.find_first_of("/?#@") != std::string::npos) return false;
    const std::size_t colon = authority.rfind(':');
    const std::string host = colon == std::string::npos ? authority : authority.substr(0, colon);
    if (host != "localhost" && host != "127.0.0.1") return false;
    if (colon == std::string::npos) return true;

    const std::string port = authority.substr(colon + 1);
    if (port.empty()) return false;
    try {
        const unsigned long number = std::stoul(port);
        return number > 0 && number <= 65535 && std::to_string(number) == port;
    } catch (const std::exception&) {
        return false;
    }
}

} // namespace

namespace GolastStudio {

void Assistant::Submit(const std::string& prompt) {
    if (busy_) {
        status_ = "Wait for the current local assistant response.";
        return;
    }
    if (prompt.empty() || prompt.size() > 4096) {
        status_ = "Prompt must contain 1 to 4096 bytes.";
        return;
    }
    const std::string endpoint = environmentValue("GOLAST_EASEL_ENDPOINT", "http://127.0.0.1:11434");
    const std::string model = environmentValue("GOLAST_EASEL_MODEL", "qwen2.5-coder:1.5b");
    if (model.size() > 128) {
        status_ = "Easel AI model name exceeds the 128 byte limit.";
        return;
    }
    if (!validLocalEndpoint(endpoint)) {
        status_ = "Easel AI only connects to an explicitly configured localhost endpoint.";
        return;
    }

    busy_ = true;
    status_ = "Requesting the local model...";
    try {
        pending_ = std::async(std::launch::async, [endpoint, model, prompt]() -> Result {
            httplib::Client client(endpoint);
            client.set_connection_timeout(std::chrono::seconds(2));
            client.set_read_timeout(std::chrono::seconds(30));
            const json request{
                {"model", model},
                {"stream", false},
                {"messages", json::array({
                    json{
                        {"role", "system"},
                        {"content",
                         "You are Easel AI, a local Golast Studio assistant. Help draft Goa/Luau scripts, "
                         "explain the current scene, and propose model/property changes. Goa currently "
                         "provides game:GetService, workspace:FireSignal, Players, RemoteEvent:FireServer, "
                         "script, and task. The starter scene currently has Camera, Terrain, and Part under "
                         "Workspace. Return suggestions only; never claim you changed or executed project "
                         "files."}
                    },
                    json{{"role", "user"}, {"content", prompt}}
                })}
            };
            const auto response = client.Post("/api/chat", request.dump(), "application/json");
            if (!response) {
                return Result{"", "Local model request failed: " + httplib::to_string(response.error())};
            }
            if (response->status != 200) {
                return Result{"", "Local model returned HTTP " + std::to_string(response->status)};
            }
            if (response->body.size() > (1U << 20)) {
                return Result{"", "Local model response exceeds the 1 MiB limit."};
            }
            try {
                const json decoded = json::parse(response->body);
                const std::string answer = decoded.at("message").at("content").get<std::string>();
                if (answer.empty()) return Result{"", "Local model returned an empty response."};
                return Result{answer, ""};
            } catch (const std::exception& error) {
                return Result{"", std::string("Could not decode the local model response: ") + error.what()};
            }
        });
    } catch (const std::exception& error) {
        busy_ = false;
        status_ = std::string("Could not start the local assistant request: ") + error.what();
    }
}

void Assistant::Update() {
    if (!busy_ || pending_.wait_for(std::chrono::seconds(0)) != std::future_status::ready) return;
    busy_ = false;
    try {
        const Result result = pending_.get();
        if (!result.error.empty()) {
            status_ = result.error;
            return;
        }
        response_ = result.response;
        status_ = "Local model response ready. Review before using or running code.";
    } catch (const std::exception& error) {
        status_ = std::string("Local assistant request failed: ") + error.what();
    }
}

} // namespace GolastStudio
