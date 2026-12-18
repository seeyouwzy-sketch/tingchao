import AVFoundation

// Share one long envelope across displays, even when the audio source changes.
// Use elapsed time rather than frame count. Missing time counts as silence.
struct SeaEnvelope {
    private let window: TimeInterval = 12
    private var previous: TimeInterval?
    private var spans: [(start: TimeInterval, end: TimeInterval, level: Double)] = []

    mutating func update(_ loudness: Float, now: TimeInterval) -> Float {
        let cutoff = now - window
        let start = max(previous ?? now, now - 0.1)
        previous = now
        while let first = spans.first, first.end <= cutoff { spans.removeFirst() }
        if loudness.isFinite && loudness > 0 && start < now {
            spans.append((start, now, min(1, Double(loudness))))
        }
        let area = spans.reduce(0.0) { total, interval in
            total + (interval.end - max(cutoff, interval.start)) * interval.level
        }
        return Float(min(1, area / window)) * 0.05
    }
}

// Only the four visual controls go to WebKit. The raw loudness stays in Swift.
struct WaveReading: Equatable {
    let swell: Float
    let beat: Float
    let glints: Float
    var loudness: Float = 0
    var waterLift: Float = 0
    var values: [Float] { [swell, beat, glints, waterLift] }
    static let quiet = WaveReading(swell: 0, beat: 0, glints: 0)
}

// The analyzer, tempo clock and pulse engine are Barbeat 2.4 (see Notices/Barbeat.txt).
// The input thread only writes to the short ring. Read once per frame, on one thread.
final class MusicAnalysis {
    let ring = SampleRingBuffer(capacity: SpectrumAnalyzer.fftSize)
    private let rate: Double
    private let options = AnalyzerOptions(bandCount: 96, sensitivityDb: 0, autoLevel: true, highGainDb: 10)
    private let spectrum = SpectrumAnalyzer()
    private let tempo = BeatTracker()
    private let pulse = BeatPulse()
    private var last: TimeInterval?

    init(sampleRate: Double) { rate = sampleRate }

    func read(now: TimeInterval = ProcessInfo.processInfo.systemUptime) -> WaveReading {
        let dt = min(0.1, max(0.001, now - (last ?? now - 1.0/30)))
        last = now
        let fresh = ring.secondsSinceLastWrite < 0.15
        spectrum.process(ring: fresh ? ring : nil, sampleRate: rate, dt: Float(dt), options: options)
        let bands = spectrum.mid
        let playing = fresh && spectrum.rms > 0.0005
        tempo.update(levels: bands.levels, playing: playing, dt: dt)
        let accent = pulse.frame(kick: bands.kick, intensity: bands.pulse, playing: playing,
                               reduceMotion: false, dt: dt, tempo: tempo)
        guard playing else { return .quiet }
        // Let sustained notes lift the line. A bass onset lifts the crests separately.
        // A confident tempo clock can keep predicting downbeats through a
        // breakdown. Without any low notes, leave the horizon undisturbed.
        let bass = bands.levels.prefix(bands.count / 6).max() ?? 0
        let beat = accent * min(1, bass * 2.5)
        let body = max(spectrum.meterLeft, spectrum.meterRight)
        let swell = min(1, body * 0.45 + bands.pulse * 0.55)
        // The top third of the log spectrum starts at ~2 kHz at 44.1/48 kHz.
        let highs = bands.levels.suffix(bands.count / 3)
        let brightness = highs.reduce(0, +) / Float(highs.count)
        let glints = min(1, brightness * 1.35 + (highs.max() ?? 0) * 0.55)
        // Use the input RMS before automatic gain or beat prediction. A long
        // soft passage should stay soft even as the spectrum adjusts to it.
        let loudness = min(1, max(0, (20 * log10f(spectrum.rms) + 55) / 45))
        return WaveReading(swell: swell, beat: beat, glints: glints, loudness: loudness)
    }
}

// AVAudioPlayer retains playback, gapless looping, fades and seeking. Follow
// its actual cursor with a small streaming decoder, never tapping system audio
// for the piano or a selected local file. Don't queue stale reads on a slow disk.
final class LocalMusicAnalysis {
    private let file: AVAudioFile
    private let buffer: AVAudioPCMBuffer
    private let analysis: MusicAnalysis
    private let decoder = DispatchQueue(label: "local.tide.track", qos: .userInitiated)
    private let available = DispatchSemaphore(value: 1)

    init?(url: URL) {
        guard let f = try? AVAudioFile(forReading: url),
              let b = AVAudioPCMBuffer(pcmFormat: f.processingFormat,
                                       frameCapacity: AVAudioFrameCount(SpectrumAnalyzer.fftSize)) else {return nil}
        file = f
        buffer = b
        analysis = MusicAnalysis(sampleRate: f.processingFormat.sampleRate)
    }

    func read(at time: TimeInterval) -> WaveReading {
        if available.wait(timeout: .now()) == .success {
            decoder.async { [self] in
                defer { available.signal() }
                // Read one display tick ahead so the window is current when consumed.
                let end = min(file.length, AVAudioFramePosition((time + 1.0/30) * file.processingFormat.sampleRate))
                let capacity = AVAudioFramePosition(buffer.frameCapacity)
                if end < file.framePosition || end - file.framePosition > capacity {
                    file.framePosition = max(0, end - capacity)
                }
                let count = end - file.framePosition
                guard count > 0, count <= capacity else {return}
                do {
                    try file.read(into: buffer, frameCount: AVAudioFrameCount(count))
                    if buffer.frameLength > 0 { analysis.ring.write(buffer.audioBufferList) }
                } catch { return }
            }
        }
        return analysis.read()
    }
}
