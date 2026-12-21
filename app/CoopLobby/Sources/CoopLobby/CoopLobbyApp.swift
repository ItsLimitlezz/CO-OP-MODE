import AppKit
import SwiftUI

@main
struct CoopLobbyApp: App {
    @NSApplicationDelegateAdaptor(AppDelegate.self) private var appDelegate
    @State private var lobby = Lobby()

    var body: some Scene {
        MenuBarExtra {
            LobbyView(lobby: lobby)
        } label: {
            Image(systemName: lobby.menuBarSymbol)
        }
        .menuBarExtraStyle(.window)
    }
}

final class AppDelegate: NSObject, NSApplicationDelegate {
    func applicationDidFinishLaunching(_ notification: Notification) {
        // Menu bar only: no Dock icon, no main window.
        NSApp.setActivationPolicy(.accessory)
    }
}
