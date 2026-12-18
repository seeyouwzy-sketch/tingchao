import AppKit
import AVFoundation
import WebKit
import Carbon.HIToolbox

final class App:NSObject,NSApplicationDelegate,WKNavigationDelegate,WKScriptMessageHandler {
    let prefs=UserDefaults.standard
    var status:NSStatusItem?
    var hotkey:EventHotKeyRef?
    var keyHandler:EventHandlerRef?
    let selection=DesktopSelection()
    var gate=AutoEntry()
    let worker=DispatchQueue(label:"local.tide.desktop",qos:.utility)
    // Used only on worker. Do not load a full transcript twice a second while waiting.
    private var watcher:(chat:SelectedChat, reader:SessionReader)?
    private var automaticEntry:AutoEntry?
    private(set) var completionPoint:NSPoint?
    var autoOn=false,opening=false,reading=false,ready=false,choosing=false
    var window:TidePanel?
    var readingDisplay:CGDirectDisplayID?
    var horizons:[CGDirectDisplayID:HorizonPanel]=[:]
    var web:WKWebView?
    var current:LocalChat?
    var feed:SessionReader?
    var generation=0,failures=0
    var pollTimer:Timer?,meter:Timer?
    var player:AVAudioPlayer?
    private var follower:MusicFollower?
    private var ownMusic=false
    private var reportsLeft=CommandLine.arguments.contains("--wave-report") ? 600 : 0
    var song:URL?
    let sea=Seascape()
    private var resumePiano:TimeInterval=0
    var soft=false, wave=WaveReading.quiet
    private var seaEnvelope=SeaEnvelope()
    private var trackAnalysis:LocalMusicAnalysis?
    var boot:[Update]=[]
    var base:URL {Bundle.main.resourceURL!}
    var verifying:Bool {
        #if VERIFY
        return true
        #else
        return false
        #endif
    }
    func applicationDidFinishLaunching(_ notification:Notification){
        if !verifying {prefs.removeObject(forKey:"linkedSession")}
        autoOn = prefs.object(forKey:"autoEntry") as? Bool ?? false
        if !verifying {
            configureBar()
            registerKey()
        }
        let timer=Timer(timeInterval:0.5,repeats:true){[weak self] _ in self?.poll()}
        timer.tolerance=0.1
        RunLoop.main.add(timer,forMode:.common);pollTimer=timer
        #if VERIFY
        verify()
        #else
        if !CommandLine.arguments.contains("--menu-only"){enter(automatic:false)}
        #endif
    }
    func applicationShouldHandleReopen(_ sender:NSApplication,hasVisibleWindows flag:Bool)->Bool {
        guard !verifying else{return false}
        if window==nil && !opening { enter(automatic:false) }
        return true
    }
    func applicationWillResignActive(_ notification:Notification){
        if !choosing && window != nil && !verifying { hide(returnToWork:false) }
    }
    func applicationWillTerminate(_ n:Notification) {
        if let hotkey {UnregisterEventHotKey(hotkey)}
        if let keyHandler {RemoveEventHandler(keyHandler)}
        follower?.stop();player?.stop();meter?.invalidate();pollTimer?.invalidate()
    }
    func idle()->TimeInterval {
        let types:[CGEventType]=[.keyDown,.flagsChanged,.mouseMoved,.leftMouseDown,.rightMouseDown,.scrollWheel,.leftMouseDragged,.rightMouseDragged,.otherMouseDragged]
        return types.map{CGEventSource.secondsSinceLastEventType(.combinedSessionState,eventType:$0)}.min() ?? 0
    }
    func poll(){
        guard !reading,!opening,window==nil || ready else{return}
        let foreground=inCodex
        if window==nil && (!foreground || !autoOn || choosing) {
            if gate.pending != nil {worker.async {self.watcher=nil}}
            gate.cancel();return
        }
        guard codex != nil else {hide(returnToWork:false);return}
        let ticket=generation,reader=feed,id=current?.id,candidate=gate.pending
        reading=true
        worker.async {
            do {
                let selected=try self.selection.current()
                var activity:TaskActivity?
                if reader==nil, let candidate, selected==candidate {
                    if self.watcher?.chat != candidate {
                        self.watcher=nil
                        if let chat=try self.selection.resolve(candidate) {
                            self.watcher=(candidate,SessionReader(chat.url))
                        }
                    }
                    if let watch=self.watcher?.reader {
                        _ = try watch.read()
                        activity=watch.activity
                    }
                } else { self.watcher=nil }
                var batch:(Bool,[Update])?
                if let reader,selected?.id==id {
                    batch=try reader.read()
                    if let batch,!batch.1.isEmpty,try self.selection.current()?.id != id {
                        DispatchQueue.main.async {self.reading=false;if ticket==self.generation {self.hide(returnToWork:false)}}
                        return
                    }
                }
                DispatchQueue.main.async {
                    self.reading=false
                    guard ticket==self.generation else{return}
                    self.failures=0
                    if let id {
                        guard selected?.id==id else{self.hide(returnToWork:false);return}
                        self.gate.observe(selected,allow:false)
                        if let batch,batch.0 || !batch.1.isEmpty {self.publish(batch.1,initial:batch.0)}
                    }else{
                        let can=self.autoOn && self.inCodex && !self.choosing
                        self.gate.observe(selected,allow:can)
                        if let activity,let candidate,self.gate.pending==candidate,activity.matches(candidate.activity) {
                            if activity.blocked {self.gate.cancel()}
                            else if self.gate.ready(activity,idle:self.idle()) {self.enter(automatic:true)}
                        }
                    }
                }
            } catch {
                DispatchQueue.main.async{
                    self.reading=false
                    if ticket==self.generation {
                        self.failures+=1;self.gate.cancel()
                        if self.failures>=2 && id != nil {self.hide(returnToWork:false)}
                    }
                }
            }
        }
    }
    func enter(automatic:Bool) {
        guard !opening,window==nil,!choosing else{return}
        guard codex != nil else {if !automatic {showOptions("请先在 Codex 中打开一条对话")};return}
        let trigger=gate
        gate.cancel();opening=true;generation+=1
        let ticket=generation
        worker.async{
            self.watcher=nil
            let loaded:(LocalChat,SessionReader,[Update],SelectedChat)? = {
                guard let selected=try? self.selection.current(),
                      !automatic || selected==trigger.pending,
                      let chat=try? self.selection.resolve(selected) else {return nil}
                let reader=SessionReader(chat.url)
                guard let initial=try? reader.read(),(try? self.selection.current())==selected else{return nil}
                return (chat,reader,initial.1,selected)
            }()
            DispatchQueue.main.async {
                guard ticket==self.generation else{return}
                self.opening=false
                guard let (chat,reader,events,choice)=loaded else {
                    if !automatic && !self.verifying {self.showOptions("请先在 Codex 打开一条本地对话")}
                    return
                }
                if automatic && (!self.inCodex || !self.autoOn || self.choosing) {return}
                if automatic && !trigger.ready(reader.activity,idle:self.idle()) {
                    self.gate=trigger
                    return
                }
                self.automaticEntry=automatic ? trigger : nil
                self.gate.observe(choice,allow:false)
                self.current=chat;self.feed=reader;self.boot=events;self.present()
            }
        }
    }
    func present(){
        guard let display=activeScreen() else {hide(returnToWork:false);return}
        let config=WKWebViewConfiguration();config.websiteDataStore = .nonPersistent()
        sea.begin();sea.configure(config)
        config.userContentController.add(self,name:"tide")
        let page=WKWebView(frame:.zero,configuration:config)
        let frame=display.frame
        let panel=TidePanel(contentRect:frame,styleMask:.borderless,backing:.buffered,defer:false)
        panel.isReleasedWhenClosed=false;panel.title="听潮";panel.animationBehavior = .none
        panel.collectionBehavior=[.canJoinAllSpaces,.fullScreenAuxiliary,.transient,.ignoresCycle]
        panel.level=verifying ? .normal:.floating;panel.backgroundColor=NSColor(calibratedRed:0.05,green:0.10,blue:0.20,alpha:1)
        panel.leave={[weak self] in self?.hide(returnToWork:true)}
        page.navigationDelegate=self;page.underPageBackgroundColor=panel.backgroundColor;panel.contentView=page
        panel.setFrame(frame,display:false)
        web=page;window=panel
        readingDisplay=display.tideID
        syncDisplays()
        let root=base.appendingPathComponent("Web")
        page.loadFileURL(root.appendingPathComponent("index.html"),allowingReadAccessTo:root)
    }
    func hide(returnToWork:Bool){
        generation+=1;gate.cancel();automaticEntry=nil;completionPoint=nil;opening=false;ready=false
        feed=nil;current=nil;boot=[];meter?.invalidate();meter=nil
        follower?.stop();follower=nil
        stopOwnMusic();wave = .quiet;seaEnvelope=SeaEnvelope();soft=false
        web?.configuration.userContentController.removeScriptMessageHandler(forName:"tide")
        web?.navigationDelegate=nil;web?.stopLoading()
        let old=window;window=nil;web=nil;old?.orderOut(nil);old?.contentView=nil;old?.close()
        releaseDisplays()
        if !verifying {NSApp.presentationOptions=[]}
        if returnToWork && !verifying {codex?.activate(options:[])}
    }
    func webView(_ page:WKWebView,decidePolicyFor action:WKNavigationAction,decisionHandler:@escaping (WKNavigationActionPolicy)->Void){
        guard let u=action.request.url,u.isFileURL,u.lastPathComponent=="index.html" else {decisionHandler(.cancel);return}
        decisionHandler(.allow)
    }
    func webView(_ page:WKWebView,didFinish navigation:WKNavigation!){
        guard page===web,let chat=current,let reader=feed else{return}
        // WebKit may have taken long enough for a new paragraph or a finish to arrive.
        // Keep the panels hidden until we have checked the tail again.
        let ticket=generation
        worker.async {
            let batch=try? reader.read()
            let selected=try? self.selection.current()
            DispatchQueue.main.async {
                guard ticket==self.generation else{return}
                guard let batch,let selected,selected.id==chat.id else{self.hide(returnToWork:false);return}
                if let trigger=self.automaticEntry {
                    guard trigger.pending==selected,self.inCodex,self.autoOn,!self.choosing else {
                        self.hide(returnToWork:false);return
                    }
                    if !trigger.ready(reader.activity,idle:self.idle()) {
                        self.hide(returnToWork:false)
                        if !reader.activity.blocked {self.gate=trigger}
                        return
                    }
                }
                if batch.0 {self.boot=[]}
                self.boot+=batch.1
                self.showScene()
            }
        }
    }
    private func showScene(){
        guard let panel=window,let page=web else{return}
        ready=true;soft=false
        send("theme",sea.theme.rawValue)
        send("setup",["motion":NSWorkspace.shared.accessibilityDisplayShouldReduceMotion,"ambient":automaticEntry != nil])
        automaticEntry=nil
        publish(boot,initial:true);boot=[]
        if !verifying {
            NSApp.activate(ignoringOtherApps:true)
            NSApp.presentationOptions=[.autoHideDock,.autoHideMenuBar]
        }
        reveal(panel,key:true)
        if !verifying {panel.makeFirstResponder(page)}
        syncDisplays()
        startMusic()
        let timer=Timer(timeInterval:1.0/30.0,repeats:true){[weak self] _ in self?.meterTick()}
        RunLoop.main.add(timer,forMode:.common);meter=timer
    }
    func send(_ event:String,_ value:Any){
        guard ready else{return}
        web?.callAsyncJavaScript("window.tide(event,value)",arguments:["event":event,"value":value],in:nil,in:.page,completionHandler:nil)
    }
    func publish(_ events:[Update],initial:Bool){
        guard ready else{return}
        if initial {completionPoint=nil}
        for e in events {
            if e.kind=="start" || e.kind=="stop" { completionPoint=nil }
            if e.kind=="done" && completionPoint==nil { completionPoint=NSEvent.mouseLocation }
        }
        send("batch",["initial":initial,"events":events.map{$0.data},"complete":completionPoint != nil])
        for scene in horizons.values {scene.complete=completionPoint != nil}
    }
    func startMusic() {
        let ticket=generation
        let watcher=MusicFollower(canCapture:!verifying && !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion) { [weak self] own in
            guard let self, self.ready, self.generation==ticket else{return}
            if own {
                self.ownMusic=true
                self.setSong(self.song)
            } else {
                self.stopOwnMusic()
            }
        }
        follower=watcher
        watcher.start()
    }
    private func stopOwnMusic(){
        ownMusic=false
        if song==nil {resumePiano=player?.currentTime ?? resumePiano}
        sea.stop()
        let previous=player;player=nil;trackAnalysis=nil
        previous?.setVolume(0,fadeDuration:0.48)
        DispatchQueue.main.asyncAfter(deadline:.now()+0.54){previous?.stop()}
    }
    func adjust(){
        player?.setVolume(verifying ? 0 : (soft ? 0.09:0.23),fadeDuration:soft ? 2.0:2.8)
        sea.finish(soft)
    }
    func setSong(_ url:URL?){
        guard ownMusic else{song=url;return}
        let file=url ?? base.appendingPathComponent("Piano.m4a")
        do {
            let new=try AVAudioPlayer(contentsOf:file)
            new.volume=0;new.isMeteringEnabled=true;new.numberOfLoops = -1
            guard new.prepareToPlay() else {throw CocoaError(.fileReadCorruptFile)}
            if song==nil,let player {resumePiano=player.currentTime}
            if url==nil {
                if resumePiano < new.duration-2 {new.currentTime=resumePiano}
                sea.play(mute:verifying)
            } else {sea.stop()}
            player?.stop();player=new;song=url
            trackAnalysis=NSWorkspace.shared.accessibilityDisplayShouldReduceMotion ? nil : LocalMusicAnalysis(url:file)
            new.play();adjust()
        }catch{
            if player==nil && url != nil {setSong(nil)}
            send("notice","无法播放这个文件，请选择其他音乐。")
        }
    }
    func checkReturn(at location:NSPoint){
        guard let start=completionPoint,!choosing else{return}
        if hypot(location.x-start.x,location.y-start.y)>=3 {hide(returnToWork:true)}
    }
    func meterTick(){
        if completionPoint != nil && !verifying {checkReturn(at:NSEvent.mouseLocation)}
        guard ready else{return}
        if let player {
            if !player.isPlaying {wave = .quiet}
            else if let trackAnalysis {wave=trackAnalysis.read(at:player.currentTime)}
            else {
                player.updateMeters()
                let power=player.averagePower(forChannel:0)
                wave=WaveReading(swell:min(1,max(0,(power+50)/39)),beat:0,glints:0,
                                 loudness:min(1,max(0,(power+55)/45)))
            }
        } else {wave=follower?.read() ?? .quiet}
        let now=ProcessInfo.processInfo.systemUptime
        wave.waterLift=seaEnvelope.update(wave.loudness,now:now)
        send("level",wave.values)
        for scene in horizons.values {scene.update(wave:wave)}
        // Opt-in renderer diagnostics. No audio samples, client names or text.
        if reportsLeft > 0, let web {
            reportsLeft -= 1
            let source=player == nil ? "external":"local"
            let sample="\(now) \(source) \(wave.swell) \(wave.beat) \(wave.glints) \(wave.waterLift)"
            web.evaluateJavaScript("[oceanMotion.amplitude,waterLift]"){value,_ in
                guard let levels=value as? [NSNumber],levels.count==2 else{return}
                FileHandle.standardOutput.write(Data("\(sample) \(levels[0].floatValue) \(levels[1].floatValue)\n".utf8))
            }
        }
    }
    @objc func builtin(){song=nil;if ready {setSong(nil)}}
    @objc func music(){
        choosing=true;gate.cancel()
        let panel=NSOpenPanel();panel.allowedContentTypes=[.audio];panel.message="选择听潮播放的本地音乐"
        NSApp.activate(ignoringOtherApps:true)
        let onClose: (NSApplication.ModalResponse)->Void = {[weak self] result in
            guard let self else{return}
            self.choosing=false
            guard result == .OK,let file=panel.url else{return}
            if self.ready {self.setSong(file)}else{self.song=file}
        }
        if let window {panel.beginSheetModal(for:window,completionHandler:onClose)} else {panel.begin(completionHandler:onClose)}
    }
    func userContentController(_ userContentController:WKUserContentController,didReceive message:WKScriptMessage) {
        guard message.webView===web,message.frameInfo.isMainFrame,let data=message.body as? [String:Any],let action=data["action"] as? String else{return}
        let flag=data["value"] as? Bool ?? false
        switch action {
        case "back":hide(returnToWork:true)
        case "duck":soft=flag;adjust()
        case "rain":if let weight=data["value"] as? NSNumber {sea.setRain(weight.floatValue)}
        default:break
        }
    }
}
