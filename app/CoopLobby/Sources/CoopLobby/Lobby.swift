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
    private nonisolated static let repoKey = "selectedRepo"
    private nonisolated static let clonesKey = "localClones"
    private nonisolated static let scriptKey = "scriptPath"

    /// The squad repo you picked, as owner/name.
    private(set) var selectedRepo: String
    /// Your GitHub repos, for the picker.
    var repos: [String] = []
    /// Where each squad repo is cloned on this Mac, keyed by owner/name.
    private(set) var localClones: [String: String]
    private(set) var customScriptPath: String
    var issues: [Issue] = []
    var me = ""
    var selected: Int?
    var state: RunState = .idle
    var log: [String] = []
    var loadError: String?
    var isLoading = false
    var isCloning = false
    /// The newest thing Claude is doing during a run, e.g. "Editing Lobby.swift".
    var activity = ""
    /// Whether the little always-on-top HUD is showing.
    private(set) var hudVisible: Bool = UserDefaults.standard.object(forKey: "hudVisible") as? Bool ?? true

    func setHUDVisible(_ on: Bool) {
        hudVisible = on
        UserDefaults.standard.set(on, forKey: "hudVisible")
    }

    @ObservationIgnored private var process: Process?
    @ObservationIgnored private var fetching = false
    @ObservationIgnored private var pollTask: Task<Void, Never>?
    /// True while the lobby dropdown is open, so the list refreshes faster.
    var lobbyOpen = false
    /// Shown when a task you picked gets claimed by someone else.
    var takenNotice: String?

    init() {
        let defaults = UserDefaults.standard
        selectedRepo = defaults.string(forKey: Self.repoKey) ?? ""
        localClones = defaults.dictionary(forKey: Self.clonesKey) as? [String: String] ?? [:]
        customScriptPath = defaults.string(forKey: Self.scriptKey) ?? ""
    }

    // MARK: - Where things live

    private var home: URL { FileManager.default.homeDirectoryForCurrentUser }

    /// Your clone of the picked repo, if this Mac has one.
    var repoURL: URL? {
        guard !selectedRepo.isEmpty, let path = localClones[selectedRepo] else { return nil }
        let url = URL(fileURLWithPath: path)
        let git = url.appendingPathComponent(".git").path
        return FileManager.default.fileExists(atPath: git) ? url : nil
    }

    /// ready-up.sh to run: the squad repo's own copy, one you picked, or the copy in
    /// this Co-op Mode checkout (the folder the app was built from).
    var scriptURL: URL? {
        var candidates: [URL] = []
        if let repo = repoURL { candidates.append(repo.appendingPathComponent("scripts/ready-up.sh")) }
        if !customScriptPath.isEmpty { candidates.append(URL(fileURLWithPath: customScriptPath)) }
        candidates.append(Self.scriptNextToSource)
        return candidates.first { FileManager.default.fileExists(atPath: $0.path) }
    }

    /// <repo>/scripts/ready-up.sh, found from this source file's location at build time.
    private nonisolated static let scriptNextToSource: URL = URL(fileURLWithPath: #filePath)
        .deletingLastPathComponent()   // CoopLobby
        .deletingLastPathComponent()   // Sources
        .deletingLastPathComponent()   // CoopLobby package
        .deletingLastPathComponent()   // app
        .deletingLastPathComponent()   // repo root
        .appendingPathComponent("scripts/ready-up.sh")

    var repoName: String {
        selectedRepo.isEmpty ? "No repo picked" : selectedRepo
    }

    /// Where you are in the "match", shown under the repo name.
    enum Stage: Equatable {
        case lobby, readyUp, warmUp, inGame, victory, dnf, dead
    }

    var stage: Stage {
        switch state {
        case .running(_, let dryRun): return dryRun ? .warmUp : .inGame
        case .prOpened: return .victory
        case .dead: return .dead
        case .failed, .lostRace, .nothingChanged: return .dnf
        case .idle, .dryRunDone: return canReadyUp ? .readyUp : .lobby
        }
    }

    var selectedIssue: Issue? {
        issues.first { $0.number == selected }
    }

    var canReadyUp: Bool {
        guard let issue = selectedIssue, repoURL != nil, scriptURL != nil, !isRunning else { return false }
        return issue.status(for: me).canReadyUp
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

    // MARK: - Picking the repo

    /// Picks the squad repo, by owner/name. Its co-op issues load from GitHub.
    func selectRepo(_ name: String) {
        let trimmed = name.trimmingCharacters(in: .whitespacesAndNewlines)
        guard trimmed.contains("/"), trimmed != selectedRepo else { return }
        selectedRepo = trimmed
        UserDefaults.standard.set(selectedRepo, forKey: Self.repoKey)
        issues = []
        selected = nil
        takenNotice = nil
        state = .idle
        Task { await refresh() }
    }

    func loadRepos() async {
        do {
            let result = try await Shell.run([
                "gh", "api", "--paginate",
                "user/repos?affiliation=owner,collaborator,organization_member&sort=pushed&per_page=100",
                "--jq", ".[].full_name",
            ], in: home)
            guard result.status == 0 else { return }
            repos = result.stdout
                .split(separator: "\n")
                .map(String.init)
                .filter { !$0.isEmpty }
        } catch {
            // The picker still takes a typed owner/name.
        }
    }

    /// Points the picked repo at a clone you already have.
    func chooseLocalFolder() {
        guard let url = pickFile(message: "Pick your clone of \(selectedRepo)", folders: true) else { return }
        Task { await useClone(url) }
    }

    /// Clones the picked repo into ~/Co-op/<name>.
    func cloneRepo() async {
        guard !selectedRepo.isEmpty, !isCloning else { return }
        isCloning = true
        defer { isCloning = false }
        let parent = home.appendingPathComponent("Co-op")
        try? FileManager.default.createDirectory(at: parent, withIntermediateDirectories: true)
        let name = selectedRepo.split(separator: "/").last.map(String.init) ?? selectedRepo
        let target = parent.appendingPathComponent(name)
        if FileManager.default.fileExists(atPath: target.appendingPathComponent(".git").path) {
            await useClone(target)   // could be an older clone of another repo with the same name
            return
        }
        do {
            let result = try await Shell.run(["gh", "repo", "clone", selectedRepo, target.path], in: parent)
            if result.status == 0 {
                setClone(target)
            } else {
                loadError = "Clone failed: \(result.stderr.trimmingCharacters(in: .whitespacesAndNewlines))"
            }
        } catch {
            loadError = "Clone failed: \(error.localizedDescription)"
        }
    }

    /// Saves a clone only if its origin is the picked repo, so Ready Up can't hit another project.
    private func useClone(_ url: URL) async {
        let repo = selectedRepo
        let origin = (try? await Shell.run(["git", "-C", url.path, "remote", "get-url", "origin"], in: home))?
            .stdout.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        guard Self.remote(origin, matches: repo) else {
            loadError = "That folder is a clone of \(origin.isEmpty ? "something else" : origin), not \(repo)."
            return
        }
        loadError = nil
        setClone(url)
    }

    /// True if a git remote URL points at owner/name (https or ssh, any case, with or without .git).
    nonisolated static func remote(_ url: String, matches repo: String) -> Bool {
        guard let range = url.range(of: "github\\.com[:/]+", options: [.regularExpression, .caseInsensitive]) else {
            return false
        }
        var path = String(url[range.upperBound...])
        while path.hasSuffix("/") { path.removeLast() }
        if path.lowercased().hasSuffix(".git") { path.removeLast(4) }
        return !repo.isEmpty && path.caseInsensitiveCompare(repo) == .orderedSame
    }

    private func setClone(_ url: URL) {
        localClones[selectedRepo] = url.path
        UserDefaults.standard.set(localClones, forKey: Self.clonesKey)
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

    /// Reloads the task list. Background polls pass quiet so the spinner doesn't flicker.
    func refresh(quiet: Bool = false) async {
        guard !fetching else { return }
        fetching = true
        if !quiet { isLoading = true }
        defer { fetching = false; isLoading = false }
        do {
            if me.isEmpty {
                let who = try await Shell.run(["gh", "api", "user", "--jq", ".login"], in: home)
                guard who.status == 0 else {
                    loadError = "gh isn't signed in. Run `gh auth login` in Terminal."
                    return
                }
                me = who.stdout.trimmingCharacters(in: .whitespacesAndNewlines)
            }
            if repos.isEmpty { await loadRepos() }
            guard !selectedRepo.isEmpty else { return }
            let list = try await Shell.run([
                "gh", "issue", "list", "--repo", selectedRepo,
                "--label", Self.taskLabel, "--state", "open", "--limit", "100",
                "--json", "number,title,url,assignees,labels",
            ], in: home)
            guard list.status == 0 else {
                loadError = list.stderr.trimmingCharacters(in: .whitespacesAndNewlines)
                issues = []
                return
            }
            let fresh = try JSONDecoder()
                .decode([Issue].self, from: Data(list.stdout.utf8))
                .sorted { $0.number < $1.number }
            // If the task you picked was free and a squadmate just claimed it, say so.
            if let pick = selected, !isRunning {
                let wasOpen = issues.first { $0.number == pick }?.status(for: me).canReadyUp ?? false
                let now = fresh.first { $0.number == pick }
                if wasOpen && !(now?.status(for: me).canReadyUp ?? false) {
                    takenNotice = now == nil
                        ? "#\(pick) is no longer open. Pick another task."
                        : "A squadmate just took #\(pick). Pick another task."
                    selected = nil
                }
            }
            issues = fresh
            if let pick = selected, !issues.contains(where: { $0.number == pick }) {
                selected = nil
            }
            loadError = nil
        } catch {
            loadError = "Couldn't run gh: \(error.localizedDescription)"
        }
    }

    // MARK: - Keeping the list live

    /// Polls GitHub so you see tasks get claimed: every 10 seconds while the lobby or HUD is
    /// showing, every 60 when both are hidden, and not at all during your own run.
    /// That's at most 360 gh calls an hour, well under GitHub's 5,000.
    func startPolling() {
        pollTask?.cancel()
        pollTask = Task { [weak self] in
            while !Task.isCancelled {
                let visible = (self?.lobbyOpen ?? false) || (self?.hudVisible ?? false)
                try? await Task.sleep(for: .seconds(visible ? 10 : 60))
                guard let self, !Task.isCancelled else { return }
                if !self.isRunning && !self.selectedRepo.isEmpty {
                    await self.refresh(quiet: true)
                }
            }
        }
    }

    func select(_ number: Int) {
        selected = number
        takenNotice = nil
    }

    // MARK: - Ready up

    /// Runs ready-up.sh for one issue and streams what it prints into the log.
    /// A dry run only shows which branch it would use and spends no Claude usage.
    func readyUp(issue: Int, dryRun: Bool) {
        guard let repo = repoURL, let script = scriptURL, process == nil else { return }
        log = []
        activity = dryRun ? "Checking which branch you'd get" : "Claiming #\(issue)"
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
        // macOS pkill needs a pattern; "." matches every child of the script.
        children.arguments = ["-INT", "-P", String(process.processIdentifier), "."]
        try? children.run()
        children.waitUntilExit()
        process.interrupt()
    }

    private func append(_ text: String) {
        let lines = Shell.stripColors(text)
            .split(separator: "\n", omittingEmptySubsequences: true)
            .map(String.init)
        let marker = "[co-op] activity: "
        if let newest = lines.last(where: { $0.hasPrefix(marker) }) {
            activity = String(newest.dropFirst(marker.count))
        }
        log.append(contentsOf: lines)
        if log.count > 400 { log.removeFirst(log.count - 400) }
    }

    private func finish(issue: Int, status: Int32, signaled: Bool, dryRun: Bool) async {
        // Let the last lines of output land before reading them.
        try? await Task.sleep(for: .milliseconds(300))
        process = nil
        activity = ""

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
