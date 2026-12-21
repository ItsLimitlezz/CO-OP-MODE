import AppKit
import Foundation
import Observation

/// What your ready-up run is doing. Later this is what the live lobby shows the squad.
enum RunState: Equatable {
    case idle
    case running(issue: Int, dryRun: Bool)
    case prOpened(issue: Int, url: URL)
    case dryRunDone(issue: Int)
    case dead
    case lostRace(issue: Int)
    case nothingChanged(issue: Int)
    case failed(String)
}

@Observable
@MainActor
final class Lobby {
    nonisolated static let taskLabel = "co-op"
    nonisolated static let claimLabel = "co-op:in-progress"
    private nonisolated static let repoKey = "repoPath"
    private nonisolated static let scriptKey = "scriptPath"

    private(set) var repoPath: String
    private(set) var customScriptPath: String
    var issues: [Issue] = []
    var me = ""
    var selected: Int?
    var state: RunState = .idle
    var log: [String] = []
    var loadError: String?
    var isLoading = false

    @ObservationIgnored private var process: Process?

    init() {
        repoPath = UserDefaults.standard.string(forKey: Self.repoKey) ?? ""
        customScriptPath = UserDefaults.standard.string(forKey: Self.scriptKey) ?? ""
    }

    // MARK: - Where things live

    var repoURL: URL? {
        guard !repoPath.isEmpty else { return nil }
        let url = URL(fileURLWithPath: repoPath)
        let git = url.appendingPathComponent(".git").path
        return FileManager.default.fileExists(atPath: git) ? url : nil
    }

    /// The squad repo's own scripts/ready-up.sh, or a copy you pointed at.
    var scriptURL: URL? {
        if let repo = repoURL {
            let bundled = repo.appendingPathComponent("scripts/ready-up.sh")
            if FileManager.default.fileExists(atPath: bundled.path) { return bundled }
        }
        guard !customScriptPath.isEmpty,
              FileManager.default.fileExists(atPath: customScriptPath) else { return nil }
        return URL(fileURLWithPath: customScriptPath)
    }

    var repoName: String {
        repoURL?.lastPathComponent ?? "No repo picked"
    }

    var isRunning: Bool {
        if case .running = state { return true }
        return false
    }

    var menuBarSymbol: String {
        switch state {
        case .running: return "bolt.fill"
        case .prOpened: return "checkmark.seal.fill"
        case .dead: return "xmark.octagon.fill"
        case .failed: return "exclamationmark.triangle.fill"
        default: return "gamecontroller.fill"
        }
    }

    // MARK: - Setup

    func chooseRepoFolder() {
        if let url = pickFile(message: "Pick your clone of the squad repo", folders: true) {
            repoPath = url.path
            UserDefaults.standard.set(repoPath, forKey: Self.repoKey)
            me = ""
            issues = []
            selected = nil
            Task { await refresh() }
        }
    }

    func chooseScript() {
        if let url = pickFile(message: "Pick ready-up.sh", folders: false) {
            customScriptPath = url.path
            UserDefaults.standard.set(customScriptPath, forKey: Self.scriptKey)
        }
    }

    private func pickFile(message: String, folders: Bool) -> URL? {
        let panel = NSOpenPanel()
        panel.message = message
        panel.canChooseDirectories = folders
        panel.canChooseFiles = !folders
        panel.allowsMultipleSelection = false
        NSApp.activate(ignoringOtherApps: true)
        return panel.runModal() == .OK ? panel.url : nil
    }

    // MARK: - Tasks from GitHub

    func refresh() async {
        guard let repo = repoURL, !isLoading else { return }
        isLoading = true
        defer { isLoading = false }
        do {
            if me.isEmpty {
                let who = try await Shell.run(["gh", "api", "user", "--jq", ".login"], in: repo)
                guard who.status == 0 else {
                    loadError = "gh isn't signed in. Run `gh auth login` in Terminal."
                    return
                }
                me = who.stdout.trimmingCharacters(in: .whitespacesAndNewlines)
            }
            let list = try await Shell.run([
                "gh", "issue", "list",
                "--label", Self.taskLabel, "--state", "open", "--limit", "100",
                "--json", "number,title,url,assignees,labels",
            ], in: repo)
            guard list.status == 0 else {
                loadError = list.stderr.trimmingCharacters(in: .whitespacesAndNewlines)
                return
            }
            issues = try JSONDecoder()
                .decode([Issue].self, from: Data(list.stdout.utf8))
                .sorted { $0.number < $1.number }
            if let pick = selected, !issues.contains(where: { $0.number == pick }) {
                selected = nil
            }
            loadError = nil
        } catch {
            loadError = "Couldn't run gh: \(error.localizedDescription)"
        }
    }

    // MARK: - Ready up

    /// Runs ready-up.sh for one issue and streams what it prints into the log.
    /// A dry run only shows which branch it would use and spends no Claude usage.
    func readyUp(issue: Int, dryRun: Bool) {
        guard let repo = repoURL, let script = scriptURL, process == nil else { return }
        log = []
        state = .running(issue: issue, dryRun: dryRun)

        let runner = Process()
        runner.executableURL = URL(fileURLWithPath: "/bin/bash")
        runner.arguments = [script.path, "--issue", String(issue)] + (dryRun ? ["--dry-run"] : [])
        runner.currentDirectoryURL = repo
        runner.environment = Shell.environment

        let out = Pipe()
        let err = Pipe()
        runner.standardOutput = out
        runner.standardError = err
        for pipe in [out, err] {
            pipe.fileHandleForReading.readabilityHandler = { [weak self] handle in
                let data = handle.availableData
                guard !data.isEmpty else {
                    handle.readabilityHandler = nil
                    return
                }
                let text = String(decoding: data, as: UTF8.self)
                Task { @MainActor in self?.append(text) }
            }
        }

        runner.terminationHandler = { [weak self] finished in
            let status = finished.terminationStatus
            let signaled = finished.terminationReason == .uncaughtSignal
            Task { @MainActor in
                await self?.finish(issue: issue, status: status, signaled: signaled, dryRun: dryRun)
            }
        }

        do {
            try runner.run()
            process = runner
        } catch {
            state = .failed("Couldn't start ready-up.sh: \(error.localizedDescription)")
        }
    }

    /// Stops the run. The script hands the task back to the squad as it exits.
    func stop() {
        guard let process else { return }
        // Interrupt Claude Code first, since bash waits for it before it can clean up.
        let children = Process()
        children.executableURL = URL(fileURLWithPath: "/usr/bin/pkill")
        children.arguments = ["-INT", "-P", String(process.processIdentifier)]
        try? children.run()
        children.waitUntilExit()
        process.interrupt()
    }

    private func append(_ text: String) {
        let lines = Shell.stripColors(text)
            .split(separator: "\n", omittingEmptySubsequences: true)
            .map(String.init)
        log.append(contentsOf: lines)
        if log.count > 400 { log.removeFirst(log.count - 400) }
    }

    private func finish(issue: Int, status: Int32, signaled: Bool, dryRun: Bool) async {
        // Let the last lines of output land before reading them.
        try? await Task.sleep(for: .milliseconds(300))
        process = nil

        if signaled {
            state = .failed("Stopped. The task went back to the squad.")
        } else {
            switch status {
            case 0:
                if dryRun {
                    state = .dryRunDone(issue: issue)
                } else if let url = pullRequestURL() {
                    state = .prOpened(issue: issue, url: url)
                } else {
                    state = .idle
                }
            case 3: state = .dead
            case 5: state = .nothingChanged(issue: issue)
            case 6: state = .lostRace(issue: issue)
            default: state = .failed(log.last ?? "ready-up.sh exited with code \(status).")
            }
        }
        await refresh()
    }

    private func pullRequestURL() -> URL? {
        for line in log.reversed() {
            if let range = line.range(of: "https://github\\.com/[^ ]+/pull/[0-9]+", options: .regularExpression) {
                return URL(string: String(line[range]))
            }
        }
        return nil
    }
}
