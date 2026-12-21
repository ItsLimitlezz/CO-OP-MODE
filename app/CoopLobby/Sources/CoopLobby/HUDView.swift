import AppKit
import SwiftUI

/// "You're in game, Claude is editing Lobby.swift." The whole HUD, one glance.
struct HUDView: View {
    @Bindable var lobby: Lobby
    var onOpen: () -> Void
    var onHide: () -> Void

    var body: some View {
        HStack(spacing: 10) {
            // A grip so it reads as a widget you can move, not a notification.
            Image(systemName: "circle.grid.2x3.fill")
                .font(.system(size: 8))
                .foregroundStyle(.quaternary)
            StageBadge(stage: lobby.stage, compact: true)
            VStack(alignment: .leading, spacing: 1) {
                Text(lobby.selectedRepo.isEmpty ? "Co-op Mode" : lobby.selectedRepo)
                    .font(.system(size: 12, weight: .semibold))
                    .lineLimit(1)
                    .truncationMode(.middle)
                Text(Headline.text(for: lobby))
                    .font(.system(size: 11))
                    .foregroundStyle(.secondary)
                    .lineLimit(1)
                    .truncationMode(.tail)
            }
            Spacer(minLength: 0)
            if case .prOpened(_, let url) = lobby.state {
                Button("PR") { NSWorkspace.shared.open(url) }
                    .controlSize(.mini)
            }
            Button(action: onHide) {
                Image(systemName: "xmark")
                    .font(.system(size: 9, weight: .bold))
                    .frame(width: 16, height: 16)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .foregroundStyle(.tertiary)
            .help("Hide the HUD. The menu bar icon brings it back.")
        }
        .padding(.leading, 10)
        .padding(.trailing, 12)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(FrostedBackground())
        .contentShape(Rectangle())
        .onTapGesture(perform: onOpen)
        .help("Click to open the lobby. Drag to move.")
    }
}
