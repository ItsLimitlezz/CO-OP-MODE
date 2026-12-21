import AppKit
import Observation
import SwiftUI

@main
struct CoopLobbyApp: App {
    @NSApplicationDelegateAdaptor(AppDelegate.self) private var appDelegate

    var body: some Scene {
        // The app lives in the menu bar and the little HUD; it has no regular windows.
        Settings { EmptyView() }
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
