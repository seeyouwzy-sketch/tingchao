import AVFoundation
import WebKit

// One timeline per app launch. A new window or display joins the same weather,
// even if WebKit takes a different amount of time to start on each monitor.
final class Seascape {
    var theme = Theme.selected(in: .standard)
    private var firstLight:TimeInterval?
    private let wind=Double.random(in:11...418)
    private var phase:TimeInterval=0
    private var origin:TimeInterval=0
    private var shift:TimeInterval=0

    func begin() {
        origin=Date().timeIntervalSince1970
        if firstLight==nil {firstLight=origin}
        let age=max(0,origin-(firstLight ?? origin))
        phase=age.truncatingRemainder(dividingBy:600)
        shift=wind+age.truncatingRemainder(dividingBy:3600)
    }
    func configure(_ config:WKWebViewConfiguration) {
        let source="window.tideWorld={theme:'\(theme.rawValue)',origin:\(origin),phase:\(phase),offset:\(shift)}"
        config.userContentController.addUserScript(WKUserScript(source:source,injectionTime:.atDocumentStart,forMainFrameOnly:true))
    }
    private var surf:AVAudioPlayer?, rain:AVAudioPlayer?
    private var rainWeight:Float=0
    private var muted=true
    private var finishing=false
    private func bed(_ name:String)->AVAudioPlayer? {
        guard let file=Bundle.main.url(forResource:name,withExtension:"caf"),
              let sound=try? AVAudioPlayer(contentsOf:file),sound.duration>0 else{return nil}
        sound.volume=0
        sound.numberOfLoops = -1
        sound.currentTime=shift.truncatingRemainder(dividingBy:sound.duration)
        sound.play()
        return sound
    }
    func play(mute:Bool) {
        muted=mute
        if surf==nil {surf=bed("Surf")}
        if rainWeight>0 && rain==nil {rain=bed("Rain")}
        mix(duration:3.6)
    }
    func setRain(_ value:Float) {
        rainWeight=max(0,min(1,value))
        if rainWeight>0 && rain==nil && surf != nil {rain=bed("Rain")}
        if rainWeight==0 {fadeOut(rain);rain=nil}
        mix(duration:1.6)
    }
    func finish(_ value:Bool) {
        finishing=value
        mix(duration:2.2)
    }
    private func mix(duration:TimeInterval) {
        let level:Float=muted ? 0 : (finishing ? 0.38:1)
        surf?.setVolume(0.037*level*(1-rainWeight*0.39),fadeDuration:duration)
        rain?.setVolume(0.052*rainWeight*level,fadeDuration:duration)
    }
    private func fadeOut(_ track:AVAudioPlayer?) {
        guard let track else{return}
        track.setVolume(0,fadeDuration:0.55)
        DispatchQueue.main.asyncAfter(deadline:.now()+0.62){track.stop()}
    }
    func stop(){
        fadeOut(surf);fadeOut(rain)
        surf=nil;rain=nil;finishing=false
    }
}
