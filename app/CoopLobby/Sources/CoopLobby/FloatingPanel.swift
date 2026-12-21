import AppKit
import SwiftUI

/// The tiny always-on-top HUD. Drag it anywhere; it remembers where you left it.
final class HUDPanel: NSPanel {
    static let size = NSSize(width: 300, height: 56)

    init<Content: View>(rootView: Content) {
        super.init(
            contentRect: NSRect(origin: .zero, size: Self.size),
            styleMask: [.borderless, .nonactivatingPanel, .fullSizeContentView],
            backing: .buffered,
            defer: false
        )
        isFloatingPanel = true
        level = .floating
        collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .stationary]
        hidesOnDeactivate = false
        isMovableByWindowBackground = true
        isReleasedWhenClosed = false
        backgroundColor = .clear
        isOpaque = false
        hasShadow = true

        let hosting = NSHostingView(rootView: rootView)
        hosting.sizingOptions = []
        hosting.wantsLayer = true
        hosting.layer?.cornerRadius = 14
        hosting.layer?.masksToBounds = true
        contentView = hosting

        setFrameAutosaveName("CoopLobbyHUD")
        if !setFrameUsingName("CoopLobbyHUD") {
            if let screen = NSScreen.main?.visibleFrame {
                setFrameOrigin(NSPoint(x: screen.maxX - Self.size.width - 16, y: screen.maxY - Self.size.height - 16))
            } else {
                center()
            }
        }
        setContentSize(Self.size)   // always HUD-sized, whatever was saved before
    }

    override var canBecomeKey: Bool { true }   // nonactivating, so it never steals focus from your editor
    override var canBecomeMain: Bool { false }
}

/// The frosted background behind the HUD.
struct FrostedBackground: NSViewRepresentable {
    func makeNSView(context: Context) -> NSVisualEffectView {
        let view = NSVisualEffectView()
        view.material = .hudWindow
        view.blendingMode = .behindWindow
        view.state = .active
        return view
    }

    func updateNSView(_ nsView: NSVisualEffectView, context: Context) {}
}
