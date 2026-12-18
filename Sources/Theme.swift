import AppKit

enum Theme: String, CaseIterable {
    case moon, galaxy

    static let key = "sceneTheme"
    var title: String { self == .moon ? "星月" : "银河" }
    static func selected(in defaults: UserDefaults) -> Theme {
        Theme(rawValue: defaults.string(forKey: key) ?? "") ?? .moon
    }
}

extension App {
    func themeOptions() -> NSMenu {
        let menu = NSMenu(title: "主题")
        for theme in Theme.allCases {
            let item = menu.addItem(withTitle: theme.title, action: #selector(selectTheme(_:)), keyEquivalent: "")
            item.target = self
            item.representedObject = theme.rawValue
            item.state = theme == sea.theme ? .on : .off
        }
        menu.addItem(.separator())
        menu.addItem(withTitle: "银河影像  ESO/S. Brunier", action: nil, keyEquivalent: "")
        return menu
    }

    @objc func selectTheme(_ item: NSMenuItem) {
        guard let name = item.representedObject as? String, let theme = Theme(rawValue: name),
              theme != sea.theme else { return }
        sea.theme = theme
        if !verifying { prefs.set(name, forKey: Theme.key) }
        send("theme", name)
        for panel in horizons.values { panel.update(wave: wave) }
    }
}
