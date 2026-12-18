import CoreAudio
import Foundation

final class MusicTap {
    private var tap:AudioObjectID=0
    private var device:AudioObjectID=0
    private var callback:AudioDeviceIOProcID?
    private struct Failure:Error {let step:String; let code:OSStatus}
    private func check(_ code:OSStatus,_ step:String)throws {
        if code != noErr {throw Failure(step:step,code:code)}
    }
    @available(macOS 14.2,*)
    func start(ids:[AudioObjectID]) throws -> MusicAnalysis {
        precondition(!ids.isEmpty)
        let desc=CATapDescription(stereoMixdownOfProcesses:ids)
        desc.name="听潮 · 音乐波形"
        desc.uuid=UUID()
        desc.isPrivate=true
        desc.muteBehavior = .unmuted
        try check(AudioHardwareCreateProcessTap(desc,&tap),"process tap")
        var format=AudioStreamBasicDescription()
        var bytes=UInt32(MemoryLayout.size(ofValue:format))
        var key=AudioObjectPropertyAddress(mSelector:kAudioTapPropertyFormat,mScope:kAudioObjectPropertyScopeGlobal,mElement:kAudioObjectPropertyElementMain)
        try check(AudioObjectGetPropertyData(tap,&key,0,nil,&bytes,&format),"format")
        guard format.mSampleRate >= 8000, format.mSampleRate <= 768000, format.mFormatID==kAudioFormatLinearPCM,format.mFormatFlags & kAudioFormatFlagIsFloat != 0,format.mBitsPerChannel==32 else{
            throw Failure(step:"unsupported format",code:-1)
        }
        let spec:[String:Any]=[
            kAudioAggregateDeviceNameKey:"听潮 · 音乐波形",
            kAudioAggregateDeviceUIDKey:UUID().uuidString,
            kAudioAggregateDeviceIsPrivateKey:true,
            kAudioAggregateDeviceTapAutoStartKey:false,
            kAudioAggregateDeviceTapListKey:[[kAudioSubTapUIDKey:desc.uuid.uuidString,kAudioSubTapDriftCompensationKey:true] as [String:Any]]
        ]
        try check(AudioHardwareCreateAggregateDevice(spec as CFDictionary,&device),"aggregate")
        let analysis=MusicAnalysis(sampleRate:format.mSampleRate)
        let ring=analysis.ring
        try check(AudioDeviceCreateIOProcIDWithBlock(&callback,device,nil){_,input,_,_,_ in
            ring.write(input)
        },"meter")
        guard let callback else{throw Failure(step:"callback",code:-1)}
        try check(AudioDeviceStart(device,callback),"start")
        return analysis
    }
    func stop(){
        if let callback {
            AudioDeviceStop(device,callback)
            AudioDeviceDestroyIOProcID(device,callback)
            self.callback=nil
        }
        if device != 0 {AudioHardwareDestroyAggregateDevice(device);device=0}
        if tap != 0, #available(macOS 14.2,*) {AudioHardwareDestroyProcessTap(tap);tap=0}
    }
    deinit {stop()}
}
