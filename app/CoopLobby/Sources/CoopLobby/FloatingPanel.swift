import AppKit
import SwiftUI

/// The tiny always-on-top HUD. Drag it anywhere; it remembers where you left it.
final class HUDPanel: NSPanel {
    static let size = NSSize(width: 300, height: 56)
    static let autosaveName = "CoopLobbyHUD"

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
        isMovableByWindowBackground = false   // DraggableHostingView does the dragging
        isReleasedWhenClosed = false
        backgroundColor = .clear
        isOpaque = false
        hasShadow = true

        let hosting = DraggableHostingView(rootView: rootView)
        hosting.sizingOptions = []
        hosting.wantsLayer = true
        hosting.layer?.cornerRadius = 14
        hosting.layer?.masksToBounds = true
        hosting.layer?.borderWidth = 0.5
        hosting.layer?.borderColor = NSColor.white.withAlphaComponent(0.12).cgColor
        contentView = hosting
        animationBehavior = .none   // appears in place, no notification-style slide

        setFrameAutosaveName(Self.autosaveName)
        if !setFrameUsingName(Self.autosaveName) {
            // First launch: bottom right, out of the way of notifications in the top corner.
            if let screen = NSScreen.main?.visibleFrame {
                setFrameOrigin(NSPoint(x: screen.maxX - Self.size.width - 20, y: screen.minY + 20))
            } else {
                center()
            }
        }
        setContentSize(Self.size)   // always HUD-sized, whatever was saved before
    }

    override var canBecomeKey: Bool { true }   // nonactivating, so it never steals focus from your editor
    override var canBecomeMain: Bool { false }
}

/// Lets you drag the HUD from anywhere on it. A press that moves more than a few points drags the
/// panel; a press that doesn't is passed through as a normal click (open the lobby, the buttons).
final class DraggableHostingView<Content: View>: NSHostingView<Content> {
    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
    override var mouseDownCanMoveWindow: Bool { false }

    override func mouseDown(with event: NSEvent) {
        guard let window else { return super.mouseDown(with: event) }
        let start = NSEvent.mouseLocation
        let origin = window.frame.origin
        var dragging = false

        while let next = window.nextEvent(matching: [.leftMouseDragged, .leftMouseUp]) {
            if next.type == .leftMouseUp {
                if dragging {
                    window.saveFrame(usingName: HUDPanel.autosaveName)
                } else {
                    // A click: hand both halves to SwiftUI so taps and buttons work as usual.
                    super.mouseDown(with: event)
                    super.mouseUp(with: next)
                }
                return
            }
            let now = NSEvent.mouseLocation
            let dx = now.x - start.x
            let dy = now.y - start.y
            if !dragging && hypot(dx, dy) < 4 { continue }
            dragging = true
            window.setFrameOrigin(NSPoint(x: origin.x + dx, y: origin.y + dy))
        }
    }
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
