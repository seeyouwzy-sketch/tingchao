import Foundation
import AVFoundation

@main struct MusicTests {
    static func main() {
        // Equal passage durations matter, regardless of the display clock.
        for hz in [20, 30, 60, 120] {
            var sea = SeaEnvelope()
            precondition(sea.update(0, now:0) == 0)
            for i in 1...(24*hz) {
                let t = Double(i) / Double(hz)
                let lift = sea.update(t <= 12 ? 1 : 0, now:t)
                let expected = 0.05 * min(t,24-t) / 12
                precondition(abs(Double(lift)-expected) < 0.000001)
            }
            precondition(sea.update(1, now:48) < 0.0005)
        }
        var hit = SeaEnvelope()
        _ = hit.update(0, now:0)
        precondition(hit.update(1, now:0.1) < 0.00042)
        precondition(hit.update(.nan, now:12.2) == 0)
        print("OK: 12s sea response, 5% limit, gradual quiet, short transients, missed ticks")
        precondition(OutputClients.isPlayer("com.netease.163music",category:nil))
        precondition(OutputClients.isPlayer("com.tencent.QQMusicMac",category:nil))
        precondition(OutputClients.isPlayer("com.apple.Music",category:nil))
        precondition(OutputClients.isPlayer("com.spotify.client",category:nil))
        precondition(OutputClients.isPlayer("org.example.player",category:"public.app-category.music"))
        precondition(!OutputClients.isPlayer("org.example.unknown",category:nil))
        var policy=MusicPolicy()
        precondition(policy.update(.quiet)==[] && policy.playingOwnMusic)
        precondition(policy.update(.uncertain)==[] && policy.playingOwnMusic)
        precondition(policy.update(.quiet)==[] && policy.playingOwnMusic)
        precondition(policy.update(.music([2]))==[] && !policy.playingOwnMusic)
        precondition(policy.update(.music([2]))==[2] && !policy.playingOwnMusic)
        for _ in 0..<25 {precondition(policy.update(.quiet)==[] && !policy.playingOwnMusic)}
        precondition(policy.update(.music([4]))==[] && !policy.playingOwnMusic)
        precondition(policy.update(.music([4]))==[4])
        var ambiguous=MusicPolicy()
        precondition(ambiguous.update(.uncertain)==[] && !ambiguous.playingOwnMusic)
        var external=MusicPolicy()
        precondition(external.update(.music([2]))==[] && !external.playingOwnMusic)
        precondition(external.update(.music([2]))==[2] && !external.playingOwnMusic)
        for rate in [44100.0, 48000.0, 96000.0] {
            let analyzer = MusicAnalysis(sampleRate: rate)
            precondition(analyzer.read() == .quiet)
            let fmt = AVAudioFormat(standardFormatWithSampleRate: rate, channels: 2)!
            let frames = Int(rate / 30)
            let buffer = AVAudioPCMBuffer(pcmFormat: fmt, frameCapacity: AVAudioFrameCount(frames))!
            buffer.frameLength = buffer.frameCapacity
            var t = 0
            func play(_ hz: Double, _ amplitude: Double) -> WaveReading {
                for i in 0..<frames {
                    let v = Float(amplitude * sin(2 * .pi * hz * Double(t*frames+i) / rate))
                    buffer.floatChannelData![0][i] = v
                    buffer.floatChannelData![1][i] = v
                }
                analyzer.ring.write(buffer.audioBufferList)
                t += 1
                let reading = analyzer.read(now: Double(t)/30)
                precondition(reading.values.allSatisfy { $0.isFinite && $0 >= 0 && $0 <= 1 })
                return reading
            }
            precondition(play(0,0) == .quiet)
            var bass = [WaveReading]()
            for i in 0..<180 {
                bass.append(play(65, i%15 < 3 ? 0.36 : 0.002))
            }
            for _ in 0..<30 { _ = play(0,0) }
            precondition(play(0,0) == .quiet)
            let bright = (0..<30).map { _ in play(8000,0.36) }
            let kick = bass.map { $0.beat }.max()!
            let highs = bright.map { $0.glints }.max()!
            let leak = bass.map { $0.glints }.max()!
            print("rate",rate,"kick",kick,"highs",highs,"leak",leak)
            precondition(kick > 0.3 && highs > 0.2 && highs > leak)
            precondition(bright.last!.beat < 0.2)
            precondition(bass.last!.swell < bass[152].swell)
            for _ in 0..<6 { _ = play(0,0) }
            precondition(play(0,0) == .quiet)
        }
        print("OK: silence, low beats, treble, player detection, track gaps and source changes")

        // Exercise the actual policy callback while permission is unavailable.
        var choices=[Bool]()
        let probe=MusicFollower(source:{ .music([20]) },canCapture:false){ own in
            choices.append(own)
            print("OK: disabled tap never selects internal sound")
        }
        probe.start()
        RunLoop.current.run(until:Date(timeIntervalSinceNow:0.85))
        precondition(choices == [false] && probe.read() == .quiet)
        probe.stop()
    }
}
