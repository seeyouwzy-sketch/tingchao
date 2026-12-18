// Bake the moon's albedo and angled light once at build time. No per-frame noise on the WebKit thread.
import Foundation
import CoreGraphics
import ImageIO
import UniformTypeIdentifiers

let size = 1024
var seed: UInt32 = 0x5ade
func rand() -> Double {
    seed = 1664525 &* seed &+ 1013904223
    return Double(seed) / 4294967296
}
let field = (0..<(256*256)).map { _ in rand() - 0.5 }
func cell(_ x:Int, _ y:Int) -> Double { field[(y & 255)*256 + (x & 255)] }
func blend(_ x: Double, _ y: Double, _ t:Double) -> Double { x + (y-x)*t }
func smooth(_ x:Double) -> Double { let f=min(1,max(0,x)); return f*f*(3-2*f) }
func noise(_ x:Double, _ y:Double) -> Double {
    let i=Int(floor(x)), j=Int(floor(y))
    let u=smooth(x-Double(i)), v=smooth(y-Double(j))
    return blend(blend(cell(i,j),cell(i+1,j),u),blend(cell(i,j+1),cell(i+1,j+1),u),v)
}
func terrain(_ x:Double,_ y:Double) -> Double {
    var v=0.0, a=1.0, u=x, w=y
    for _ in 0..<9 {
        v += a*noise(u,w)
        a *= 0.71
        (u,w)=(1.66*u-1.24*w+10,1.24*u+1.66*w-11)
    }
    return v
}
func channel(_ x:Double)->UInt8 { UInt8(max(0,min(255,x))) }
var pixels=[UInt8](repeating: 0, count: size*size*4)
for j in 0..<size {
    for i in 0..<size {
        let x=2*(Double(i)+0.5)/Double(size)-1, y=2*(Double(j)+0.5)/Double(size)-1
        let r2=x*x+y*y
        guard r2<=1.002 else { continue }
        let z=sqrt(max(0,1-r2))
        let u=6.5*x/(z+1)+4.32, v=6.5*y/(z+1)-1.78
        let t=terrain(u+noise(u,v)*0.6,v+noise(v,u)*0.6)
        let dust=terrain(4*u,4*v)*0.32+0.08*(rand()-0.5)
        let sea=smooth((-t+dust-0.08)*2.55)
        let light=0.58*x - 0.68*y + 0.45*z
        let side=smooth((light+0.32+0.035*t)*1.52)
        let dawn=smooth((light+0.83)*1.43)
        let rim=pow(r2,11)*0.32+pow(r2,64)*0.45
        let relief=(sea*29 - 13*t - 36*dust - 3)*(0.44+0.56*z)
        let red=blend(109,241,dawn)+side*17+rim*115
        let green=blend(127,189,dawn)+side*58+rim*104
        let blue=blend(180,177,dawn)+side*51+rim*71
        let k=(j*size+i)*4
        pixels[k]=channel(red-relief*0.76)
        pixels[k+1]=channel(green-relief*0.93)
        pixels[k+2]=channel(blue-relief)
        pixels[k+3]=255
    }
}
let input=CGDataProvider(data: Data(pixels) as CFData)!
let bitmap=CGImage(width:size,height:size,bitsPerComponent:8,bitsPerPixel:32,bytesPerRow:size*4,
    space:CGColorSpaceCreateDeviceRGB(),bitmapInfo:CGBitmapInfo(rawValue:CGImageAlphaInfo.last.rawValue),
    provider:input,decode:nil,shouldInterpolate:true,intent:.defaultIntent)!
let url=URL(fileURLWithPath:CommandLine.arguments[1])
let out=CGImageDestinationCreateWithURL(url as CFURL,UTType.png.identifier as CFString,1,nil)!
CGImageDestinationAddImage(out,bitmap,nil)
precondition(CGImageDestinationFinalize(out))
