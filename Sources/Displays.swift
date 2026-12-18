import AppKit
import WebKit

extension NSScreen {
    var tideID: CGDirectDisplayID {
        (deviceDescription[NSDeviceDescriptionKey("NSScreenNumber")] as! NSNumber).uint32Value
    }
}

// An auxiliary screen never takes first responder or gets a conversation bridge.
final class HorizonPanel: NSPanel {
    let surface: WKWebView
    private let sea: Seascape
    var complete = false
    var leave: (() -> Void)?
    override var canBecomeKey: Bool { false }
    override var canBecomeMain: Bool { false }

    init(screen: NSScreen, root: URL, sea: Seascape) {
        self.sea = sea
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        sea.configure(config)
        surface = WKWebView(frame: .zero, configuration: config)
        super.init(contentRect: screen.frame, styleMask: [.borderless, .nonactivatingPanel],
                   backing: .buffered, defer: false)
        title = "听潮"
        isReleasedWhenClosed = false
        hidesOnDeactivate = false
        animationBehavior = .none
        collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .transient, .ignoresCycle]
        level = .floating
        backgroundColor = NSColor(calibratedRed: 0.03, green: 0.07, blue: 0.16, alpha: 1)
        surface.underPageBackgroundColor = backgroundColor
        contentView = surface
        setFrame(screen.frame, display: false)
        surface.loadFileURL(root.appendingPathComponent("horizon.html"), allowingReadAccessTo: root)
    }
    override func sendEvent(_ event: NSEvent) {
        if event.type == .leftMouseUp { leave?(); return }
        super.sendEvent(event)
    }
    func update(wave: WaveReading) {
        guard !surface.isLoading else { return }
        surface.callAsyncJavaScript("receiveWave(value); if(world.theme!==theme) setSceneTheme(theme); if(stage.dataset.complete!==String(done)) stage.dataset.complete=done",
                                    arguments: ["value": wave.values, "done":complete, "theme":sea.theme.rawValue],
                                    in: nil, in: .page, completionHandler: nil)
    }
    func dismissScene() {
        orderOut(nil)
        leave = nil
        surface.stopLoading()
        contentView = nil
        close()
    }
}

extension App {
    func reveal(_ panel:NSWindow, key:Bool=false) {
        let fade = !verifying && !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion
        if verifying {panel.ignoresMouseEvents=true;panel.level = .floating;panel.alphaValue=0.01}
        else if fade {panel.alphaValue=0}
        if key && !verifying {panel.makeKeyAndOrderFront(nil)}
        else {panel.orderFrontRegardless()}
        if fade {
            NSAnimationContext.runAnimationGroup { context in
                context.duration=0.72
                context.timingFunction=CAMediaTimingFunction(name:.easeInEaseOut)
                panel.animator().alphaValue=1
            }
        }
    }

    func applicationDidChangeScreenParameters(_ notification: Notification) {
        guard window != nil else { return }
        syncDisplays()
    }

    // Hold the reading screen for this immersion. If it disappears, move the
    // existing reader to a remaining display without resetting scroll or audio.
    func syncDisplays() {
        let screens = NSScreen.screens
        guard let panel = window else { return }
        guard let primary = screens.first(where: { $0.tideID == readingDisplay }) ?? activeScreen() ?? screens.first else {
            hide(returnToWork: false)
            return
        }
        readingDisplay = primary.tideID
        let extras = screens.filter { $0.tideID != primary.tideID }
        let needed = Set(extras.map { $0.tideID })
        for id in Set(horizons.keys).subtracting(needed) {
            horizons.removeValue(forKey: id)?.dismissScene()
        }
        if panel.frame != primary.frame { panel.setFrame(primary.frame, display: true) }
        for screen in extras {
            let auxiliary: HorizonPanel
            if let existing = horizons[screen.tideID] {
                auxiliary = existing
                if existing.frame != screen.frame { existing.setFrame(screen.frame, display: true) }
            } else {
                auxiliary = HorizonPanel(screen: screen, root: base.appendingPathComponent("Web"), sea: sea)
                auxiliary.complete = completionPoint != nil
                auxiliary.leave = { [weak self] in self?.hide(returnToWork: true) }
                horizons[screen.tideID] = auxiliary
            }
            if ready && !auxiliary.isVisible {
                reveal(auxiliary)
            }
        }
    }

    func releaseDisplays() {
        readingDisplay = nil
        let old = horizons
        horizons.removeAll()
        for auxiliary in old.values { auxiliary.dismissScene() }
    }
}
