#ifndef GOLAST_STUDIO_AI_HPP
#define GOLAST_STUDIO_AI_HPP

#include <future>
#include <string>

namespace GolastStudio {

class Assistant {
public:
    Assistant() = default;
    Assistant(const Assistant&) = delete;
    Assistant& operator=(const Assistant&) = delete;

    void Submit(const std::string& prompt);
    void Update();
    bool Busy() const noexcept { return busy_; }
    const std::string& Status() const noexcept { return status_; }
    const std::string& Response() const noexcept { return response_; }

private:
    struct Result {
        std::string response;
        std::string error;
    };

    std::future<Result> pending_;
    bool busy_{false};
    std::string status_{"Local assistant ready"};
    std::string response_;
};

} // namespace GolastStudio

#endif
