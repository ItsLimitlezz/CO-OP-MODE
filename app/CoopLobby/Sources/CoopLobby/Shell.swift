import Foundation

/// Runs command-line tools (git, gh, the ready-up script) the way Terminal would.
enum Shell {
    /// Apps opened from Finder or Xcode get a short PATH that misses Homebrew and
    /// Claude Code, so borrow the PATH from the user's login shell once.
    static let loginPath: String = {
        let fallback = "/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"
        let process = Process()
        process.executableURL = URL(fileURLWithPath: "/bin/zsh")
        process.arguments = ["-lc", "printf %s \"$PATH\""]
        let out = Pipe()
        process.standardOutput = out
        process.standardError = FileHandle.nullDevice
        do { try process.run() } catch { return fallback }
        let data = out.fileHandleForReading.readDataToEndOfFile()
        process.waitUntilExit()
        let path = String(decoding: data, as: UTF8.self).trimmingCharacters(in: .whitespacesAndNewlines)
        return path.isEmpty ? fallback : "\(path):\(fallback)"
    }()

    static var environment: [String: String] {
        var env = ProcessInfo.processInfo.environment
        env["PATH"] = loginPath
        env["NO_COLOR"] = "1"
        return env
    }

    struct Output {
        let status: Int32
        let stdout: String
        let stderr: String
    }

    /// Runs a command to the end, off the main thread, and returns what it printed.
    static func run(_ arguments: [String], in directory: URL) async throws -> Output {
        try await withCheckedThrowingContinuation { continuation in
            DispatchQueue.global(qos: .userInitiated).async {
                do {
                    continuation.resume(returning: try runBlocking(arguments, in: directory))
                } catch {
                    continuation.resume(throwing: error)
                }
            }
        }
    }

    /// The blocking part, kept out of async code so waiting on the process is allowed.
    private static func runBlocking(_ arguments: [String], in directory: URL) throws -> Output {
        let process = Process()
        process.executableURL = URL(fileURLWithPath: "/usr/bin/env")
        process.arguments = arguments
        process.currentDirectoryURL = directory
        process.environment = Shell.environment
        let out = Pipe()
        let err = Pipe()
        process.standardOutput = out
        process.standardError = err
        try process.run()

        // Drain stderr on another thread so a chatty command can't fill a pipe and hang.
        let errBox = DataBox()
        let errDone = DispatchGroup()
        errDone.enter()
        DispatchQueue.global().async {
            errBox.data = err.fileHandleForReading.readDataToEndOfFile()
            errDone.leave()
        }
        let outData = out.fileHandleForReading.readDataToEndOfFile()
        errDone.wait()
        process.waitUntilExit()

        return Output(
            status: process.terminationStatus,
            stdout: String(decoding: outData, as: UTF8.self),
            stderr: String(decoding: errBox.data, as: UTF8.self)
        )
    }

    /// The script colors its output for Terminal. Strip that for the log view.
    static func stripColors(_ text: String) -> String {
        text.replacingOccurrences(of: "\u{1B}\\[[0-9;]*m", with: "", options: .regularExpression)
    }
}

/// Holds bytes read on a background thread until the reader is done.
private final class DataBox: @unchecked Sendable {
    var data = Data()
}
