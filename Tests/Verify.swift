import WebKit
import AppKit

extension App {
    // Muted diagnostic overlay. It neither activates the app nor takes mouse events.
    func verify(){
        if ProcessInfo.processInfo.environment["TIDE_GALAXY"] == "1" { sea.theme = .galaxy }
        if ProcessInfo.processInfo.environment["TIDE_CADENCE"]=="1" {cadenceTest();return}
        autoOn=false
        let env=ProcessInfo.processInfo.environment
        func report(_ text:String){FileHandle.standardOutput.write(Data((text+"\n").utf8))}
        func later(_ t:Double,_ f:@escaping ()->Void){DispatchQueue.main.asyncAfter(deadline:.now()+t,execute:f)}
        func probe(_ cmd:String) {
            guard let page=web else{report("panel not open");return}
            let js="(()=>{"+cmd+";draw(clock());return [window.oceanError||stage.dataset.ocean,Math.round(waterAt/1000),document.hidden,flow.lines.length,flow.running,flow.held,stage.dataset.view,cv.width,reader.focus,reader.box.scrollTop,reader.end(),innerWidth,innerHeight].join('|')})()"
            page.evaluateJavaScript(js){v,e in report("view=\(v ?? e?.localizedDescription ?? "failed")")}
        }
        func shot(_ page:WKWebView, _ name:String) {
            guard let dir=env["TIDE_VERIFY_DIR"] else{return}
            if page === web {
                guard let id=env["TIDE_VERIFY_EXPECTED"],current?.id==id,(try? selection.current())?.id==id else{return}
            }
            let conf=WKSnapshotConfiguration()
            conf.snapshotWidth=NSNumber(value:Double(page.frame.width)/Double(page.window?.backingScaleFactor ?? 1))
            page.takeSnapshot(with:conf){image,error in
                guard let raw=image?.tiffRepresentation,let bmp=NSBitmapImageRep(data:raw),
                     let jpg=bmp.representation(using:.jpeg,properties:[.compressionFactor:0.93]) else{
                   report("capture failed"); return
                }
                try? jpg.write(to:URL(fileURLWithPath:dir).appendingPathComponent(name+".jpg"))
                report("capture \(name) \(bmp.pixelsWide)×\(bmp.pixelsHigh)")
            }
        }
        func displays(_ label:String) {
            let screens=NSScreen.screens
            var ok=self.horizons.count+1==screens.count
            for screen in screens {
                let main=self.readingDisplay==screen.tideID
                let aux=self.horizons[screen.tideID]
                guard let panel:NSWindow=main ? self.window : aux,
                      let page=main ? self.web : aux?.surface else {ok=false;continue}
                let covers=panel.frame==screen.frame && page.frame.size==screen.frame.size && panel.isVisible && panel.canBecomeKey==main
                ok=ok && covers
                report("\(label) \(screen.localizedName) reading=\(main) covers=\(covers) window=\(panel.frame) page=\(page.frame.size) keyable=\(panel.canBecomeKey)")
                if !main {
                    page.evaluateJavaScript("[stage.dataset.ready,cv.width,cv.height,typeof window.waveLevel,!!document.querySelector('#rail,#caption,button'),document.body.innerText.trim().length,stage.dataset.complete].join('|')"){
                        v,e in report("landscape=\(v ?? e?.localizedDescription ?? "failed")")
                    }
                }
                shot(page,"\(label)-\(main ? "reader" : "sea-\(screen.tideID)")")
            }
            report("covered=\(ok)")
        }
        report("accessory=\(NSApp.activationPolicy() == .accessory) hotkey=\(hotkey != nil) menu=\(status != nil) parked=\(window==nil && web==nil && horizons.isEmpty)")
        enter(automatic:false)
        if env["TIDE_THEMES"]=="1" {
            let first = sea.theme
            func inspect(_ label:String) {
                for view in [self.web].compactMap({$0}) + self.horizons.values.map({$0.surface}) {
                    view.evaluateJavaScript("[world.theme,stage.dataset.atlas,gl.getError(),themeMix,window.oceanError,window.chartErrorMessage,stage.dataset.view].join('|')") {v,e in
                        report("\(label) theme=\(v ?? e?.localizedDescription ?? "failed")")
                    }
                }
            }
            func select(_ theme:Theme) {
                let menu=self.themeOptions()
                let checks=menu.items.filter{$0.state == .on}
                precondition(checks.count==1 && checks.first?.representedObject as? String == self.sea.theme.rawValue)
                let match=menu.items.first{$0.representedObject as? String == theme.rawValue}!
                self.selectTheme(match)
                precondition(self.sea.theme == theme)
            }
            later(1.6){
                guard self.ready,self.current?.id==env["TIDE_VERIFY_EXPECTED"] else {report("route mismatch");NSApp.terminate(nil);return}
                inspect("initial")
                self.web?.evaluateJavaScript("openView(true)")
                select(.galaxy)
            }
            later(4.5){inspect("galaxy");displays("galaxy")}
            later(5.0){self.web?.evaluateJavaScript("openView(false)")}
            later(7.5){displays("lyrics")}
            later(8.1){
                if let other=self.horizons.keys.first {self.readingDisplay=other;self.syncDisplays()}
                self.web?.evaluateJavaScript("openView(true)")
            }
            later(10.7){inspect("rejoined");displays("wide")}
            later(11.3){select(.moon)}
            later(13.6){inspect("moon");displays("moon")}
            later(14.3){select(first);self.hide(returnToWork:false);NSApp.terminate(nil)}
            return
        }
        if env["TIDE_WEATHER"]=="1" {
            // Inspect all phases in the actual windows. No synthetic chat or time
            // controls are included in the distributable.
            let skies=["calm","stars","lights","mist","rain"]
            later(1.65) {
                guard self.current?.id==env["TIDE_VERIFY_EXPECTED"],self.ready else {report("route mismatch");NSApp.terminate(nil);return}
                self.web?.evaluateJavaScript("openView(true)")
            }
            for (i,name) in skies.enumerated() {
                let at=3.15+Double(i)*1.35
                later(at) {
                    let command="world.phase=\(120*i);world.offset=35"
                    for view in [self.web].compactMap({$0})+self.horizons.values.map({$0.surface}) {
                        view.evaluateJavaScript(command+";[world.origin,world.phase,stage.dataset.ocean,window.oceanError].join('|')") {v,e in report("\(name) sky=\(v ?? e?.localizedDescription ?? "failed")")}
                    }
                }
                later(at+0.83){displays(name)}
            }
            later(10.3){self.hide(returnToWork:false);NSApp.terminate(nil)}
            return
        }
        if let file=env["TIDE_COMPLETION_RECORD"] {
            // Replay only a recorded terminal marker. Never inject a pointer event into macOS.
            pollTimer?.invalidate()
            later(2.25) {
                guard self.ready,let id=env["TIDE_VERIFY_EXPECTED"],self.current?.id==id,
                      let data=try? Data(contentsOf:URL(fileURLWithPath:file)),
                      let done=Update.decode(data), done.kind=="done" else {report("missing recording or route");NSApp.terminate(nil);return}
                self.checkReturn(at:NSPoint(x:-400,y:-400))
                report("running_stays=\(self.ready && self.completionPoint==nil) muted=\(self.player?.volume==0)")
                self.publish([done],initial:false)
            }
            later(4.8) {
                displays("complete")
                self.web?.evaluateJavaScript("[stage.dataset.complete,stage.dataset.view,getComputedStyle(q('#finish')).opacity,getComputedStyle(q('#exit')).display,getComputedStyle(q('#reader')).opacity,getComputedStyle(q('#caption')).opacity,ducked].join('|')") {v,e in report("finish=\(v ?? e?.localizedDescription ?? "failed")")}
            }
            later(5.65) {
                if let other=self.horizons.keys.first {self.readingDisplay=other;self.syncDisplays()}
            }
            later(8.25) {displays("other")}
            later(9.1) {
                guard let point=self.completionPoint else {report("not armed");return}
                self.checkReturn(at:NSPoint(x:point.x+1,y:point.y+1))
                report("jitter_stays=\(self.ready)")
                self.checkReturn(at:NSPoint(x:point.x+3,y:point.y))
                report("motion_released=\(self.window==nil && self.web==nil && self.meter==nil && self.horizons.isEmpty && self.completionPoint==nil && self.player==nil)")
            }
            later(9.85){NSApp.terminate(nil)}
            return
        }
        later(1.45) {
            report("matched=\(self.current != nil && self.current?.id == (try? self.selection.current())?.id) playing=\(self.player?.isPlaying==true) muted=\(self.player?.volume==0)")
            probe("openView(false)")
        }
        later(3.9){probe("");displays("reading")}
        later(4.4){probe("reader.step(-1)")}
        later(4.7){probe("")}
        later(5.5){probe("")}
        later(5.9){probe("reader.step(1);openView(true)")}
        later(9.7){probe("");displays("free")}
        later(10.55){
            guard self.window != nil,let other=self.horizons.keys.first else{return}
            // Exercise the re-layout path without changing macOS display settings.
            self.readingDisplay=other
            self.syncDisplays()
        }
        later(13.55){probe("");displays("swapped")}
        later(14.15){probe("openView(false)")}
        later(16.5){probe("reader.box.scrollBy(0,-37)")}
        later(16.65){probe("reader.box.scrollBy(0,-139)")}
        later(16.75){probe("reader.box.scrollBy(0,-14)")}
        later(16.85){probe("reader.box.scrollBy(0,190)")}
        later(17.3){probe("")}
        later(17.7){self.hide(returnToWork:false)}
        later(18.45){
            report("released=\(self.window==nil && self.feed==nil && self.web==nil && self.player==nil && self.meter==nil && self.horizons.isEmpty && self.readingDisplay==nil)")
            NSApp.terminate(nil)
        }
    }
}
