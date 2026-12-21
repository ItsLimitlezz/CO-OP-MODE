import AppKit
import SwiftUI

@main
struct CoopLobbyApp: App {
    @NSApplicationDelegateAdaptor(AppDelegate.self) private var appDelegate

    var body: some Scene {
        // The menu bar icon shows your stage at a glance and brings the floating lobby back.
        MenuBarExtra {
            Button("Show Lobby") { appDelegate.showLobby() }
            Button("Hide Lobby") { appDelegate.hideLobby() }
            Divider()
            Button("Quit Co-op Mode") { NSApp.terminate(nil) }
        } label: {
            Image(systemName: appDelegate.lobby.menuBarSymbol)
        }
        .menuBarExtraStyle(.menu)
    }
}

@MainActor
final class AppDelegate: NSObject, NSApplicationDelegate {
    let lobby = Lobby()
    private var panel: FloatingPanel?

    func applicationDidFinishLaunching(_ notification: Notification) {
        // No Dock icon. The lobby floats above other windows instead.
        NSApp.setActivationPolicy(.accessory)
        showLobby()
    }

    func showLobby() {
        if panel == nil {
            panel = FloatingPanel(rootView: LobbyView(lobby: lobby))
        }
        panel?.orderFrontRegardless()
        panel?.makeKey()
    }

    func hideLobby() {
        panel?.orderOut(nil)
    }
}
