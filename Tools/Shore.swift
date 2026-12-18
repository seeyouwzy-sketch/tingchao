// Bake two seamless, stereo sound beds. No microphone, system audio or network.
// A broad, slowly breaking swell and a finer band of scattered rain.
import AVFoundation

let root=URL(fileURLWithPath:CommandLine.arguments[1])
let rate=24000
let format=AVAudioFormat(standardFormatWithSampleRate:Double(rate),channels:2)!
let tau=2*Double.pi
struct Noise {
    var seed:UInt32
    mutating func next()->Double {
        seed ^= seed << 13;seed ^= seed >> 17;seed ^= seed << 5
        return Double(seed)/2147483648-1
    }
}
struct Filter {
    var value=0.0
    let gain:Double
    init(_ hz:Double){gain=1-exp(-tau*hz/Double(rate))}
    mutating func pass(_ x:Double)->Double{value+=gain*(x-value);return value}
}
func bake(_ name:String,seconds:Int,rain:Bool) throws {
    let count=seconds*rate, overlap=3*rate
    let buffer=AVAudioPCMBuffer(pcmFormat:format,frameCapacity:AVAudioFrameCount(count))!
    buffer.frameLength=AVAudioFrameCount(count)
    for c in 0..<2 {
        var rng=Noise(seed:UInt32(9325421+587*c+(rain ? 7745 : 0)))
        var sub=Filter(58),low=Filter(232),mid=Filter(871),high=Filter(4250),slow=Filter(7)
        var drops=0.0, freq=0.0, phase=0.0
        var data=[Double](repeating:0,count:count+overlap)
        for i in data.indices {
            let t=Double(i)/Double(rate), u=t-Double(c)*0.36
            let swell=(1+sin(0.746*u+0.56*sin(0.254*u)+0.32*cos(0.111*u)))*0.5
            let wash=pow((1+sin(0.746*u+0.56*sin(0.254*u)+0.32*cos(0.111*u)-0.92))*0.5,2.6)
            let x=rng.next()
            let hiss=high.pass(x), body=mid.pass(hiss), bass=low.pass(body)
            let air=slow.pass(x)*5
            let roar=(bass-sub.pass(bass))*(0.29+0.69*swell)
            let foam=(body-bass)*(0.085+0.24*wash)+(hiss-body)*(0.012+0.095*wash)
            if rain {
                if rng.next() > 0.995 {
                    drops=0.046*(0.52+rng.next()*0.47)
                    freq=tau*(1420+940*rng.next())/Double(rate)
                    phase=0
                }
                drops *= 0.987
                phase += freq
                data[i]=(0.13*(hiss-body)+0.21*(body-bass)+0.34*bass+sin(phase)*drops)*(0.88+0.08*sin(0.57*u)+air)
            } else {
                data[i]=roar+foam*(1+air)
            }
        }
        var energy=0.0
        for i in 0..<count {
            if i<overlap {
                let angle=Double(i)/Double(overlap)*Double.pi/2
                data[i]=sin(angle)*data[i]+cos(angle)*data[count+i]
            }
            energy+=data[i]*data[i]
        }
        let gain=0.075/sqrt(energy/Double(count))
        for i in 0..<count {buffer.floatChannelData![c][i]=Float(data[i]*gain)}
    }
    let settings:[String:Any]=[AVFormatIDKey:kAudioFormatLinearPCM, AVSampleRateKey:rate, AVNumberOfChannelsKey:2,
        AVLinearPCMBitDepthKey:16,AVLinearPCMIsFloatKey:false,AVLinearPCMIsBigEndianKey:false]
    let out=try AVAudioFile(forWriting:root.appendingPathComponent(name+".caf"),settings:settings)
    try out.write(from:buffer)
}
try bake("Surf",seconds:53,rain:false)
try bake("Rain",seconds:37,rain:true)
