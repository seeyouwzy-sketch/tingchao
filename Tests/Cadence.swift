import AppKit
import WebKit
import AVFoundation

extension App {
    // Count WebKit draw submissions, not scanout. No snapshots or message bodies.
    func cadenceTest() {
        autoOn=false
        func log(_ text:String) { FileHandle.standardOutput.write(Data((text+"\n").utf8)) }
        func later(_ t:Double,_ action:@escaping ()->Void) {DispatchQueue.main.asyncAfter(deadline:.now()+t,execute:action)}
        func each(_ action:(WKWebView,String)->Void) {
            if let web {action(web,"reader")}
            for pane in horizons.values {action(pane.surface,"scenery")}
        }
        let install = """
        (()=>{
          const render=renderSea
          let last,periods=[],costs=[],amplitudes=[],levels=[],late=[],timeSkips=[]
          renderSea=function(t,amount,...rest) {
            const start=performance.now()
            if (!Number.isFinite(t) || !Number.isFinite(amount)) throw Error('invalid frame')
            if(last!==undefined) {
              if (start-last>32) late.push([Math.round(start),Math.round(start-last),+rest[0].toFixed(4),costs.at(-1)])
              if (t<window.prevPhase) timeSkips.push(t)
              periods.push(start-last)
              amplitudes.push(Math.abs(amount-levels.at(-1)))
            }
            last=start;window.prevPhase=t;levels.push(amount)
            render(t,amount,...rest)
            costs.push(performance.now()-start)
          }
          window.takeStats=()=>{
            const count=periods.length
            const sum=periods.reduce((a,b)=>a+b,0)
            const q=(l,p)=>+l.slice().sort((a,b)=>a-b)[Math.floor(p*l.length)]?.toFixed(2)
            const result={count, fps:+(1000*count/sum).toFixed(2),p50:q(periods,.5),p95:q(periods,.95),max:Math.max(...periods),cpu95:q(costs,.95),peakCost:Math.max(...costs),deltaMax:+Math.max(...amplitudes).toFixed(4),levelMax:+Math.max(...levels).toFixed(3),hidden:document.hidden, width:innerWidth,late:late.slice(0,6),timeSkips:timeSkips.length}
            last=undefined;periods=[];costs=[];amplitudes=[];levels=[];late=[];timeSkips=[]
            return JSON.stringify(result)
          }
          return true
        })()
        """
        func sample(_ phase:String) {
            each{ page,name in
                page.evaluateJavaScript("takeStats()"){v,e in log("\(phase) \(name) \(v ?? e?.localizedDescription ?? "-")")}
            }
        }
        enter(automatic:false)
        later(1.5){
            guard let web=self.web, let player=self.player,player.volume==0 else {log("not ready"); NSApp.terminate(nil);return}
            web.evaluateJavaScript("openView(false)")
            each {page,_ in page.evaluateJavaScript(install){_,e in if let e {log(e.localizedDescription)}}}
            log("started muted, screens=\(1+self.horizons.count)")
        }
        later(2.5){sample("warmup")}
        if ProcessInfo.processInfo.environment["TIDE_SWITCHES"]=="1" {
            for i in 0..<10 {
                later(3+2.4*Double(i)) {
                    self.web?.evaluateJavaScript("openView(\(i%2==0 ? "true":"false"))")
                }
                later(5.35+2.4*Double(i)){sample("transition-\(i)")}
            }
            later(27.6){self.hide(returnToWork:false);NSApp.terminate(nil)}
            return
        }
        later(7.5){sample("lines");self.web?.evaluateJavaScript("openView(true)")}
        later(9.5){sample("switch");if let p=self.player {p.currentTime=p.duration-2.4;log("before loop \(p.currentTime)")}}
        later(14.5){sample("loop");log("after loop \(self.player?.currentTime ?? -1)")}
        later(15){self.hide(returnToWork:false);NSApp.terminate(nil)}
    }
}
