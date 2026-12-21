import AppKit
import Observation
import SwiftUI

/// Starts the app with plain AppKit. A SwiftUI App needs at least one scene, and even an empty
/// Settings scene can pop up a blank window, so there are no scenes at all: just the menu bar
/// icon, its dropdown and the HUD.
@main
@MainActor
enum CoopLobbyMain {
    private static let delegate = AppDelegate()

    static func main() {
        let app = NSApplication.shared
        app.setActivationPolicy(.accessory)   // no Dock icon, no main window
        app.delegate = delegate
        app.run()
    }
}

/// Two pieces: a tiny always-on-top HUD that says how your run is going, and the full lobby
/// that drops down from the menu bar icon (or opens when you click the HUD).
@MainActor
final class AppDelegate: NSObject, NSApplicationDelegate, NSPopoverDelegate {
    let lobby = Lobby()
    private var statusItem: NSStatusItem?
    private let popover = NSPopover()
    private var hud: HUDPanel?

    func applicationDidFinishLaunching(_ notification: Notification) {
        NSApp.setActivationPolicy(.accessory)   // no Dock icon
        NSApp.windows.filter { !($0 is HUDPanel) && $0.isVisible && $0.styleMask.contains(.titled) }
            .forEach { $0.close() }

        let item = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
        item.button?.target = self
        item.button?.action = #selector(toggleLobby)
        statusItem = item
        updateMenuBarIcon()

        let lobbyView = LobbyView(
            lobby: lobby,
            onToggleHUD: { [weak self] in self?.toggleHUD() }
        )
        let host = NSHostingController(rootView: lobbyView)
        host.sizingOptions = [.preferredContentSize]   // the dropdown is exactly as tall as its content
        popover.contentViewController = host
        popover.behavior = .transient
        popover.animates = true
        popover.delegate = self

        if lobby.hudVisible { showHUD() }
        Task { await lobby.refresh() }
        lobby.startPolling()
    }

    // Clicking the app in Xcode or Finder again shouldn't open any window.
    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        false
    }

    // Faster polling while the dropdown is open, and a fresh list the moment it opens.
    func popoverWillShow(_ notification: Notification) {
        lobby.lobbyOpen = true
        Task { await lobby.refresh(quiet: true) }
    }

    func popoverDidClose(_ notification: Notification) {
        lobby.lobbyOpen = false
    }

    /// Opens or closes the full lobby under the menu bar icon.
    @objc func toggleLobby() {
        guard let button = statusItem?.button else { return }
        if popover.isShown {
            popover.performClose(nil)
        } else {
            NSApp.activate(ignoringOtherApps: true)
            popover.show(relativeTo: button.bounds, of: button, preferredEdge: .minY)
            popover.contentViewController?.view.window?.makeKey()
        }
    }

    func showHUD() {
        if hud == nil {
            hud = HUDPanel(rootView: HUDView(
                lobby: lobby,
                onOpen: { [weak self] in self?.toggleLobby() },
                onHide: { [weak self] in self?.toggleHUD() }
            ))
        }
        hud?.orderFrontRegardless()
    }

    func toggleHUD() {
        if lobby.hudVisible {
            hud?.orderOut(nil)
            lobby.setHUDVisible(false)
        } else {
            lobby.setHUDVisible(true)
            showHUD()
        }
    }

    /// Keeps the menu bar icon in step with your stage.
    private func updateMenuBarIcon() {
        let symbol = withObservationTracking {
            lobby.menuBarSymbol
        } onChange: { [weak self] in
            Task { @MainActor in self?.updateMenuBarIcon() }
        }
        statusItem?.button?.image = NSImage(systemSymbolName: symbol, accessibilityDescription: "Co-op Mode")
    }
}
