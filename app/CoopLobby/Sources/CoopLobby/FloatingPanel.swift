import AppKit
import SwiftUI

/// A small always-on-top window you can drag anywhere and resize, like a game overlay.
final class FloatingPanel: NSPanel {
    init<Content: View>(rootView: Content) {
        super.init(
            contentRect: NSRect(x: 0, y: 0, width: 400, height: 640),
            styleMask: [.titled, .closable, .resizable, .fullSizeContentView, .nonactivatingPanel],
            backing: .buffered,
            defer: false
        )
        isFloatingPanel = true
        level = .floating
        collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary]
        hidesOnDeactivate = false
        isMovableByWindowBackground = true
        isReleasedWhenClosed = false
        titleVisibility = .hidden
        titlebarAppearsTransparent = true
        standardWindowButton(.miniaturizeButton)?.isHidden = true
        standardWindowButton(.zoomButton)?.isHidden = true
        backgroundColor = .clear
        isOpaque = false
        hasShadow = true
        contentMinSize = NSSize(width: 360, height: 460)

        let hosting = NSHostingView(rootView: rootView)
        hosting.sizingOptions = []   // let the window size itself; the view fills it
        contentView = hosting

        setFrameAutosaveName("CoopLobbyPanel")
        if frame.width < 360 || !setFrameUsingName("CoopLobbyPanel") {
            setContentSize(NSSize(width: 400, height: 640))
            center()
        }
    }

    // Let the panel take typing (the repo field) without pulling focus from other apps.
    override var canBecomeKey: Bool { true }
    override var canBecomeMain: Bool { false }
}

/// The frosted background behind the lobby.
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
