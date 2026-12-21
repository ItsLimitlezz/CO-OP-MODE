import AppKit
import SwiftUI

struct LobbyView: View {
    @Bindable var lobby: Lobby

    @State private var typedRepo = ""

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            header
            Divider()
            repoPicker
            if !lobby.selectedRepo.isEmpty {
                if lobby.repoURL == nil { cloneBar }
                taskList
                if lobby.repoURL != nil && lobby.scriptURL == nil { missingScript }
                readyUpButtons
                statusCard
                logView
            }
            Divider()
            footer
        }
        .padding(12)
        .frame(width: 380)
        .task { await lobby.refresh() }
    }

    // MARK: - Header

    private var header: some View {
        HStack {
            Image(systemName: "gamecontroller.fill")
                .font(.title2)
            VStack(alignment: .leading, spacing: 1) {
                Text("Co-op Mode").font(.headline)
                Text(lobby.me.isEmpty ? lobby.repoName : "\(lobby.repoName) · @\(lobby.me)")
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }
            Spacer()
            if lobby.isLoading { ProgressView().controlSize(.small) }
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
            .frame(maxHeight: 180)
        }
    }

    // MARK: - Ready up

    private var selectedIssue: Issue? {
        lobby.issues.first { $0.number == lobby.selected }
    }

    private var canReadyUp: Bool {
        guard let issue = selectedIssue, lobby.repoURL != nil, lobby.scriptURL != nil, !lobby.isRunning else {
            return false
        }
        return issue.status(for: lobby.me).canReadyUp
    }

    private var readyUpButtons: some View {
        HStack {
            if lobby.isRunning {
                Button(role: .destructive) { lobby.stop() } label: {
                    Label("Stop", systemImage: "stop.fill").frame(maxWidth: .infinity)
                }
                .controlSize(.large)
            } else {
                Button {
                    if let issue = selectedIssue { lobby.readyUp(issue: issue.number, dryRun: false) }
                } label: {
                    Label("Ready Up", systemImage: "bolt.fill").frame(maxWidth: .infinity)
                }
                .buttonStyle(.borderedProminent)
                .controlSize(.large)
                .disabled(!canReadyUp)

                Button("Dry Run") {
                    if let issue = selectedIssue { lobby.readyUp(issue: issue.number, dryRun: true) }
                }
                .controlSize(.large)
                .disabled(!canReadyUp)
                .help("Shows which task and branch you'd get. Uses no Claude usage.")
            }
        }
    }

    // MARK: - Status

    @ViewBuilder
    private var statusCard: some View {
        switch lobby.state {
        case .idle:
            EmptyView()
        case .running(let issue, let dryRun):
            StatusLine(
                symbol: "bolt.fill", color: .yellow,
                text: dryRun ? "Dry run on #\(issue)…" : "Your Claude is working on #\(issue)…"
            )
        case .dryRunDone(let issue):
            StatusLine(symbol: "eye", color: .blue,
                       text: "Dry run OK for #\(issue). Nothing was claimed or run.")
        case .prOpened(let issue, let url):
            HStack {
                StatusLine(symbol: "checkmark.seal.fill", color: .green, text: "PR open for #\(issue).")
                Spacer()
                Button("Open PR") { NSWorkspace.shared.open(url) }.controlSize(.small)
            }
        case .dead:
            StatusLine(symbol: "xmark.octagon.fill", color: .red,
                       text: "Dead. You hit your Claude usage limit. The task went back to the squad.")
        case .lostRace(let issue):
            StatusLine(symbol: "person.2.fill", color: .orange,
                       text: "A squadmate grabbed #\(issue) first. Pick another task.")
        case .nothingChanged(let issue):
            StatusLine(symbol: "questionmark.circle", color: .orange,
                       text: "Claude finished #\(issue) without changing any files.")
        case .failed(let message):
            StatusLine(symbol: "exclamationmark.triangle.fill", color: .red, text: message)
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

private struct StatusLine: View {
    let symbol: String
    let color: Color
    let text: String

    var body: some View {
        Label {
            Text(text).font(.callout).fixedSize(horizontal: false, vertical: true)
        } icon: {
            Image(systemName: symbol).foregroundStyle(color)
        }
    }
}
