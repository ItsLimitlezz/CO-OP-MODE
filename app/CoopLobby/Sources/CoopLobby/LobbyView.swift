import AppKit
import SwiftUI

struct LobbyView: View {
    @Bindable var lobby: Lobby

    @State private var typedRepo = ""

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            header
            Divider()
            repoPicker
            if !lobby.selectedRepo.isEmpty {
                if lobby.repoURL == nil { cloneBar }
                taskList
                if lobby.repoURL != nil && lobby.scriptURL == nil { missingScript }
                readyUpButtons
                logView
            } else {
                Spacer(minLength: 0)
            }
            Divider()
            footer
        }
        .padding(.horizontal, 14)
        .padding(.top, 30)       // room for the panel's close button
        .padding(.bottom, 12)
        .frame(minWidth: 360, maxWidth: .infinity, minHeight: 460, maxHeight: .infinity, alignment: .top)
        .background(FrostedBackground().ignoresSafeArea())
        .task { await lobby.refresh() }
    }

    // MARK: - Header: repo, stage, what's happening

    private var header: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(alignment: .firstTextBaseline) {
                Text(lobby.selectedRepo.isEmpty ? "Co-op Mode" : lobby.selectedRepo)
                    .font(.title3.weight(.bold))
                    .lineLimit(1)
                    .truncationMode(.middle)
                Spacer()
                if lobby.isLoading { ProgressView().controlSize(.small) }
                if !lobby.me.isEmpty {
                    Text("@\(lobby.me)").font(.caption).foregroundStyle(.secondary)
                }
            }
            HStack(spacing: 8) {
                StageBadge(stage: lobby.stage)
                Text(headline)
                    .font(.callout)
                    .foregroundStyle(.secondary)
                    .lineLimit(2)
                    .truncationMode(.tail)
                    .animation(.default, value: headline)
                Spacer(minLength: 0)
                if case .prOpened(_, let url) = lobby.state {
                    Button("Open PR") { NSWorkspace.shared.open(url) }
                        .controlSize(.small)
                }
            }
        }
    }

    /// One line on what's going on, live while Claude works.
    private var headline: String {
        switch lobby.state {
        case .running(let issue, let dryRun):
            let now = lobby.activity.isEmpty ? "Working…" : lobby.activity
            return dryRun ? "Warm-up on #\(issue): \(now)" : "#\(issue): \(now)"
        case .prOpened(let issue, _):
            return "PR open for #\(issue). Your raid leader can review it."
        case .dryRunDone(let issue):
            return "Warm-up done for #\(issue). Nothing claimed, no usage spent."
        case .dead:
            return "Usage limit hit. You're out until it resets, and the task went back to the squad."
        case .lostRace(let issue):
            return "A squadmate grabbed #\(issue) first. Pick another task."
        case .nothingChanged(let issue):
            return "Claude finished #\(issue) without changing any files."
        case .failed(let message):
            return message
        case .idle:
            if let issue = lobby.selectedIssue, lobby.canReadyUp { return "#\(issue.number) picked. Ready when you are." }
            if lobby.selectedRepo.isEmpty { return "Pick a squad repo to join its lobby." }
            return "Pick a task to get ready."
        }
    }

    // MARK: - Repo

    private var repoPicker: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text("SQUAD REPO").font(.caption2.weight(.semibold)).foregroundStyle(.secondary)
            HStack {
                Menu {
                    if lobby.repos.isEmpty {
                        Text("Loading your repos…")
                    }
                    ForEach(lobby.repos, id: \.self) { name in
                        Button(name) { lobby.selectRepo(name) }
                    }
                } label: {
                    Text(lobby.selectedRepo.isEmpty ? "Pick a repo" : lobby.selectedRepo)
                        .lineLimit(1)
                }
                .menuStyle(.borderlessButton)
                .fixedSize()
                Spacer()
            }
            HStack {
                TextField("or type owner/name", text: $typedRepo)
                    .textFieldStyle(.roundedBorder)
                    .onSubmit { useTypedRepo() }
                Button("Use") { useTypedRepo() }
                    .disabled(!typedRepo.contains("/"))
            }
            .controlSize(.small)
        }
    }

    private func useTypedRepo() {
        lobby.selectRepo(typedRepo)
        typedRepo = ""
    }

    private var cloneBar: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text("Ready Up needs a clone of \(lobby.selectedRepo) on this Mac.")
                .font(.caption)
                .foregroundStyle(.secondary)
            HStack {
                Button(lobby.isCloning ? "Cloning…" : "Clone to ~/Co-op") {
                    Task { await lobby.cloneRepo() }
                }
                .disabled(lobby.isCloning)
                Button("I Have a Clone…") { lobby.chooseLocalFolder() }
            }
            .controlSize(.small)
        }
    }

    private var missingScript: some View {
        HStack {
            Text("Can't find ready-up.sh.")
                .font(.caption)
                .foregroundStyle(.orange)
            Spacer()
            Button("Choose Script…") { lobby.chooseScript() }
                .controlSize(.small)
        }
    }

    // MARK: - Tasks

    private var taskList: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text("TASKS").font(.caption2.weight(.semibold)).foregroundStyle(.secondary)
            if let error = lobby.loadError {
                Text(error).font(.caption).foregroundStyle(.red)
            } else if lobby.issues.isEmpty && !lobby.isLoading {
                Text("No open co-op tasks in this repo. Ask your raid leader for some.")
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }
            ScrollView {
                VStack(spacing: 2) {
                    ForEach(lobby.issues) { issue in
                        IssueRow(
                            issue: issue,
                            status: issue.status(for: lobby.me),
                            isSelected: lobby.selected == issue.number
                        ) {
                            lobby.selected = issue.number
                        }
                    }
                }
            }
            .frame(minHeight: 120, maxHeight: .infinity)
        }
    }

    // MARK: - Ready up

    private var readyUpButtons: some View {
        HStack {
            if lobby.isRunning {
                Button(role: .destructive) { lobby.stop() } label: {
                    Label("Stop", systemImage: "stop.fill").frame(maxWidth: .infinity)
                }
                .controlSize(.large)
            } else {
                Button {
                    if let issue = lobby.selectedIssue { lobby.readyUp(issue: issue.number, dryRun: false) }
                } label: {
                    Label("Ready Up", systemImage: "bolt.fill").frame(maxWidth: .infinity)
                }
                .buttonStyle(.borderedProminent)
                .controlSize(.large)
                .disabled(!lobby.canReadyUp)

                Button("Dry Run") {
                    if let issue = lobby.selectedIssue { lobby.readyUp(issue: issue.number, dryRun: true) }
                }
                .controlSize(.large)
                .disabled(!lobby.canReadyUp)
                .help("Shows which task and branch you'd get. Uses no Claude usage.")
            }
        }
    }

    private var logView: some View {
        DisclosureGroup("Log") {
            ScrollView {
                Text(lobby.log.isEmpty ? "Nothing yet." : lobby.log.joined(separator: "\n"))
                    .font(.system(.caption2, design: .monospaced))
                    .textSelection(.enabled)
                    .frame(maxWidth: .infinity, alignment: .leading)
            }
            .frame(height: 110)
        }
        .font(.caption)
    }

    // MARK: - Footer

    private var footer: some View {
        HStack {
            Button { Task { await lobby.refresh() } } label: {
                Image(systemName: "arrow.clockwise")
            }
            .help("Refresh tasks")
            .disabled(lobby.isLoading)

            if lobby.repoURL != nil {
                Button("Change Clone…") { lobby.chooseLocalFolder() }
                    .disabled(lobby.isRunning)
            }
            Spacer()
            Button("Quit") { NSApp.terminate(nil) }
        }
        .controlSize(.small)
    }
}

private struct IssueRow: View {
    let issue: Issue
    let status: Issue.Status
    let isSelected: Bool
    let select: () -> Void

    var body: some View {
        Button(action: select) {
            HStack(spacing: 8) {
                Text("#\(issue.number)")
                    .font(.system(.caption, design: .monospaced))
                    .foregroundStyle(.secondary)
                Text(issue.title)
                    .lineLimit(1)
                    .truncationMode(.tail)
                Spacer()
                Text(status.label)
                    .font(.caption2.weight(.medium))
                    .padding(.horizontal, 6)
                    .padding(.vertical, 2)
                    .background(badgeColor.opacity(0.18), in: Capsule())
                    .foregroundStyle(badgeColor)
            }
            .padding(.horizontal, 8)
            .padding(.vertical, 5)
            .background(
                isSelected ? Color.accentColor.opacity(0.18) : Color.clear,
                in: RoundedRectangle(cornerRadius: 6)
            )
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .opacity(status.canReadyUp ? 1 : 0.55)
    }

    private var badgeColor: Color {
        switch status {
        case .free: return .green
        case .yours: return .blue
        case .taken: return .secondary
        case .inProgress: return .orange
        }
    }
}

/// The game-style stage under the repo name: In Lobby, Ready Up, In Game, Victory, DNF, Dead.
private struct StageBadge: View {
    let stage: Lobby.Stage

    var body: some View {
        Label(title, systemImage: symbol)
            .font(.caption.weight(.heavy))
            .labelStyle(.titleAndIcon)
            .padding(.horizontal, 8)
            .padding(.vertical, 3)
            .background(color.opacity(0.2), in: Capsule())
            .foregroundStyle(color)
            .fixedSize()
    }

    private var title: String {
        switch stage {
        case .lobby: return "IN LOBBY"
        case .readyUp: return "READY UP"
        case .warmUp: return "WARM-UP"
        case .inGame: return "IN GAME"
        case .victory: return "VICTORY"
        case .dnf: return "DNF"
        case .dead: return "DEAD"
        }
    }

    private var symbol: String {
        switch stage {
        case .lobby: return "person.3.fill"
        case .readyUp: return "checkmark.circle.fill"
        case .warmUp: return "figure.run"
        case .inGame: return "bolt.fill"
        case .victory: return "trophy.fill"
        case .dnf: return "flag.slash.fill"
        case .dead: return "xmark.octagon.fill"
        }
    }

    private var color: Color {
        switch stage {
        case .lobby: return .secondary
        case .readyUp: return .green
        case .warmUp: return .blue
        case .inGame: return .yellow
        case .victory: return .green
        case .dnf: return .orange
        case .dead: return .red
        }
    }
}
