import AppKit
import Carbon.HIToolbox

final class TidePanel:NSWindow {
    override var canBecomeKey:Bool {true}
    override var canBecomeMain:Bool {true}
    var leave:(()->Void)?
    override func cancelOperation(_ sender:Any?) {leave?()}
    override func performKeyEquivalent(with event:NSEvent)->Bool {
        if event.modifierFlags.contains(.command){
            if event.charactersIgnoringModifiers=="w" {leave?();return true}
            if event.charactersIgnoringModifiers=="q" {NSApp.terminate(nil);return true}
        }
        return super.performKeyEquivalent(with:event)
    }
}

extension App {
    static let desktopBundle="com.openai.codex"
    var codex:NSRunningApplication? {
        NSRunningApplication.runningApplications(withBundleIdentifier:Self.desktopBundle).first
    }
    var inCodex:Bool {NSWorkspace.shared.frontmostApplication?.bundleIdentifier==Self.desktopBundle}
    func configureBar(){
        let entry=NSStatusBar.system.statusItem(withLength:NSStatusItem.squareLength)
        status=entry
        if let b=entry.button {
            b.image=NSImage(systemSymbolName:"waveform",accessibilityDescription:"听潮")
            b.image?.isTemplate=true
            b.setAccessibilityLabel("听潮")
            b.target=self;b.action = #selector(itemClick)
            b.sendAction(on:[.leftMouseUp,.rightMouseUp])
        }
        refreshTooltip()
    }
    func refreshTooltip(){
        status?.button?.toolTip="听潮 · 当前 Codex 对话"+(hotkey == nil ? "":"  ⌃⌥↩")+" · 右键设置"
    }
    func registerKey(){
        var kind=EventTypeSpec(eventClass:OSType(kEventClassKeyboard),eventKind:UInt32(kEventHotKeyPressed))
        let ref=Unmanaged.passUnretained(self).toOpaque()
        let handler=InstallEventHandler(GetApplicationEventTarget(), { _, event, context -> OSStatus in
            guard let context,let event else{return OSStatus(eventNotHandledErr)}
            var key=EventHotKeyID()
            let ok=GetEventParameter(event,EventParamName(kEventParamDirectObject),EventParamType(typeEventHotKeyID),nil,MemoryLayout<EventHotKeyID>.size,nil,&key)
            guard ok==noErr,key.signature==0x54494445 else{return OSStatus(eventNotHandledErr)}
            let owner=Unmanaged<App>.fromOpaque(context).takeUnretainedValue()
            DispatchQueue.main.async{owner.toggle()}
            return noErr
        },1,&kind,ref,&keyHandler)
        guard handler==noErr else{return}
        let key=EventHotKeyID(signature:0x54494445,id:1)
        let result=RegisterEventHotKey(UInt32(kVK_Return),UInt32(controlKey | optionKey),key,GetApplicationEventTarget(),0,&hotkey)
        if result != noErr {hotkey=nil}
        refreshTooltip()
    }
    @objc func itemClick(){
        if NSApp.currentEvent?.type == .rightMouseUp || NSApp.currentEvent?.modifierFlags.contains(.control)==true {showOptions();return}
        toggle()
    }
    func showOptions(_ note:String?=nil){
        guard let b=status?.button else{return}
        let m=NSMenu()
        func add(_ name:String,_ action:Selector?) -> NSMenuItem {
            let i=m.addItem(withTitle:name,action:action,keyEquivalent:"");i.target=self;return i
        }
        if let note {_ = add(note,nil);m.addItem(.separator())}
        let t=window == nil ? "进入当前对话":"返回 Codex"
        _=add(t+(hotkey != nil ? "     ⌃⌥↩":""),#selector(toggle))
        add("安静等待 30 秒后自动进入",#selector(switchAuto)).state=autoOn ? .on:.off
        m.addItem(.separator())
        add("主题",nil).submenu=themeOptions()
        m.addItem(.separator())
        _=add("选择本地音乐…",#selector(music))
        _=add("使用内置钢琴曲",#selector(builtin))
        m.addItem(.separator())
        _=add("退出听潮",#selector(quit))
        m.popUp(positioning:nil,at:NSPoint(x:0,y:b.bounds.minY-3),in:b)
    }
    @objc func quit(){NSApp.terminate(nil)}
    @objc func switchAuto(){autoOn.toggle();prefs.set(autoOn,forKey:"autoEntry");gate.cancel()}
    @objc func toggle(){
        if window != nil || opening {hide(returnToWork:true);return}
        enter(automatic:false)
    }
    func activeScreen()->NSScreen?{
        guard let id=codex?.processIdentifier,let first=NSScreen.screens.first else{return NSScreen.main}
        let list=CGWindowListCopyWindowInfo([.optionOnScreenOnly,.excludeDesktopElements],kCGNullWindowID) as? [[String:Any]] ?? []
        for win in list where win["kCGWindowOwnerPID"] as? Int32==id && win["kCGWindowLayer"] as? Int==0 {
            guard let d=win["kCGWindowBounds"] as? [String:CGFloat],
                  let x=d["X"],let y=d["Y"],let w=d["Width"],let h=d["Height"],w>350,h>280 else{continue}
            let pt=NSPoint(x:x+w/2,y:first.frame.maxY-(y+h/2))
            if let display=NSScreen.screens.first(where:{$0.frame.contains(pt)}) {return display}
        }
        return NSScreen.main
    }
}
