import AppKit
import CoreAudio
import os

// Output activity can be read without recording. Only tap a positively
// identified player; an unrecognised or ambiguous source stays private.
enum AudioSource: Equatable {
    case quiet
    case uncertain
    case music([AudioObjectID])
}

struct MusicPolicy {
    private var previous: AudioSource?
    private var external = false
    private(set) var playingOwnMusic = false

    // Once the listener takes over, do not bring back the piano in a track
    // gap or after an intentional pause. A new immersion makes a new choice.
    mutating func update(_ source: AudioSource) -> [AudioObjectID] {
        defer { previous=source }
        switch source {
        case .quiet:
            playingOwnMusic = !external
        case .uncertain:
            if previous == source || previous == nil { playingOwnMusic=false }
        case .music(let ids):
            external=true
            playingOwnMusic=false
            if previous == source { return ids }
        }
        return []
    }
}

enum OutputClients {
    private static let players:Set<String> = [
        "com.netease.163music", "com.tencent.qqmusicmac", "com.apple.music",
        "com.spotify.client", "com.kugou.mac", "com.tidal.desktop", "com.apple.itunes",
        "com.roon.roon", "com.foobar2000.mac", "com.coppertino.vox"
    ]
    static func isPlayer(_ bundle:String, category:String?) -> Bool {
        let id=bundle.lowercased()
        return players.contains(id) || category=="public.app-category.music"
    }

    private static func property(_ selector:AudioObjectPropertySelector) -> AudioObjectPropertyAddress {
        AudioObjectPropertyAddress(mSelector:selector,mScope:kAudioObjectPropertyScopeGlobal,mElement:kAudioObjectPropertyElementMain)
    }
    private static func number(_ id:AudioObjectID,_ key:AudioObjectPropertySelector)->UInt32? {
        var address=property(key), value:UInt32=0, size=UInt32(MemoryLayout<UInt32>.size)
        return AudioObjectGetPropertyData(id,&address,0,nil,&size,&value)==noErr ? value:nil
    }
    static func current() -> AudioSource {
        guard #available(macOS 14.2, *) else { return legacyOutput() }
        let system=AudioObjectID(kAudioObjectSystemObject)
        var address=property(kAudioHardwarePropertyProcessObjectList), bytes:UInt32=0
        guard AudioObjectGetPropertyDataSize(system,&address,0,nil,&bytes)==noErr else{return .uncertain}
        let size=MemoryLayout<AudioObjectID>.stride
        if bytes==0 {return .quiet}
        var all=[AudioObjectID](repeating:0,count:Int(bytes)/size)
        let status=all.withUnsafeMutableBytes {
            AudioObjectGetPropertyData(system,&address,0,nil,&bytes,$0.baseAddress!)
        }
        guard status==noErr else{return .uncertain}
        var music=[String:[AudioObjectID]](), unknown=false
        for id in all.prefix(Int(bytes)/size) {
            guard let on=number(id,kAudioProcessPropertyIsRunningOutput) else {unknown=true;continue}
            guard on != 0 else{continue}
            guard let raw=number(id,kAudioProcessPropertyPID) else {unknown=true;continue}
            let pid=pid_t(bitPattern:raw)
            if pid==getpid() {continue}
            let app=NSRunningApplication(processIdentifier:pid)
            let bundle=app?.bundleIdentifier ?? ""
            // System sound effects should not interrupt the background track.
            if ["com.apple.audio.coreaudiod","com.apple.audio.SystemSoundServer","com.apple.notificationcenterui"].contains(bundle) {continue}
            let category=app?.bundleURL.flatMap{Bundle(url:$0)}?.object(forInfoDictionaryKey:"LSApplicationCategoryType") as? String
            if isPlayer(bundle,category:category) {
                music[bundle,default:[]].append(id)
            } else {unknown=true}
        }
        if music.count==1,let ids=music.values.first {return .music(ids.sorted())}
        return unknown || !music.isEmpty ? .uncertain:.quiet
    }

    // Older systems lack process taps. Check the output device before
    // starting our own player; after that its activity includes us.
    private static func legacyOutput()->AudioSource {
        guard let device=number(AudioObjectID(kAudioObjectSystemObject),kAudioHardwarePropertyDefaultOutputDevice),
              let active=number(device,kAudioDevicePropertyDeviceIsRunningSomewhere) else{return .uncertain}
        return active==0 ? .quiet:.uncertain
    }
}

// All HAL configuration, including a possible consent prompt, is off the
// render thread. No audio device or permission check while the app is parked.
final class MusicFollower {
    private let queue=DispatchQueue(label:"local.tide.output")
    private var timer:DispatchSourceTimer?
    private var capture:MusicTap?
    private var policy=MusicPolicy()
    private var target=[AudioObjectID]()
    private var lastChoice:Bool?
    private let observeOwnMusic:(Bool)->Void
    private let source:()->AudioSource
    private let canCapture:Bool
    // Swap the whole analysis window on a source change. Only the display
    // timer advances the spectrum; no lock is held while running the FFT.
    private let input=OSAllocatedUnfairLock(initialState: MusicAnalysis?.none)
    func read() -> WaveReading {
        input.withLock { $0 }?.read() ?? .quiet
    }

    init(source:@escaping ()->AudioSource=OutputClients.current,canCapture:Bool=true,
         onChoice:@escaping (Bool)->Void) {
        self.source=source
        self.canCapture=canCapture
        self.observeOwnMusic=onChoice
    }
    func start(){
        let watch=DispatchSource.makeTimerSource(queue:queue)
        watch.schedule(deadline:.now(),repeating:.milliseconds(350),leeway:.milliseconds(35))
        watch.setEventHandler{[weak self] in self?.check()}
        timer=watch
        watch.resume()
    }
    private func check(){
        if #unavailable(macOS 14.2), lastChoice != nil {return}
        let ids=policy.update(source())
        let own=policy.playingOwnMusic
        if own != lastChoice {
            lastChoice=own
            DispatchQueue.main.async{[weak self] in self?.observeOwnMusic(own)}
        }
        guard canCapture, ids != target else{return}
        target=ids
        capture?.stop();capture=nil
        input.withLock { $0=nil }
        guard !ids.isEmpty, #available(macOS 14.2, *) else{return}
        let tap=MusicTap()
        do {
            let analysis=try tap.start(ids:ids)
            input.withLock { $0=analysis }
            capture=tap
        } catch {
            tap.stop()
            // Denial, an unavailable device or protected audio must never
            // be a reason to start our player or repeatedly ask for access.
            NSLog("Tide: external wave unavailable (%@)",String(describing:error))
        }
    }
    func stop(){
        timer?.cancel();timer=nil
        queue.async { [self] in capture?.stop();capture=nil;input.withLock { $0=nil } }
    }
}
