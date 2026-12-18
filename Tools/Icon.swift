import AppKit
let dir=URL(fileURLWithPath:CommandLine.arguments[1])
for side in [16,32,128,256,512] {
 for scale in [1,2] {
    let sz=side*scale
    let pixels=NSBitmapImageRep(bitmapDataPlanes:nil,pixelsWide:sz,pixelsHigh:sz,bitsPerSample:8,samplesPerPixel:4,hasAlpha:true,isPlanar:false,colorSpaceName:.deviceRGB,bytesPerRow:0,bitsPerPixel:0)!
    let nc=NSGraphicsContext(bitmapImageRep:pixels)!
    NSGraphicsContext.saveGraphicsState(); NSGraphicsContext.current=nc
    let g=nc.cgContext
    g.scaleBy(x:CGFloat(sz)/1024,y:CGFloat(sz)/1024)
    func color(_ h:Int,_ a:CGFloat=1)->NSColor {NSColor(srgbRed:CGFloat(h>>16)/255,green:CGFloat(h>>8&255)/255,blue:CGFloat(h&255)/255,alpha:a)}
    let edge=NSBezierPath(roundedRect:NSRect(x:95,y:95,width:834,height:834),xRadius:188,yRadius:188)
    g.saveGState()
    g.setShadow(offset:CGSize(width:0,height:-14),blur:24,color:color(0x030e2c,0.32).cgColor)
    color(0x142849).setFill();edge.fill();g.restoreGState()
    edge.addClip()
    NSGradient(colors:[color(0x07163a),color(0x172e84),color(0x8e87cf),color(0xfebab0),color(0x5c80c5),color(0x174588),color(0x061733)])!.draw(in:edge,angle:-90)
    let disc=NSBezierPath(ovalIn:NSRect(x:370,y:470,width:285,height:285))
    g.saveGState();g.setShadow(offset:.zero,blur:88,color:color(0xffc789,.pi/4).cgColor)
    color(0xffedcd).setFill();disc.fill();g.restoreGState()
    for i in 0...4 {
        let p=NSBezierPath();p.move(to:.init(x:30,y:0))
        for j in 0...512 {
            let x=CGFloat(j*2), y=CGFloat(502-i*56)+CGFloat(60-i*4)*sin(x/160+Double(i)*1.05+0.3)
            p.line(to:.init(x:x,y:y))
        }
        p.line(to:.init(x:1080,y:0));p.close()
        color([0x4166be,0x244fa0,0x163680,0x0a2858,0x07183b][i],0.92).setFill();p.fill()
        color(0xb9eeff,0.18).setStroke();p.lineWidth=2;p.stroke()
    }
    g.setShadow(offset:.zero,blur:14,color:color(0x9df4ff,0.5).cgColor)
    color(0xfdfeff).setStroke()
    let bars=[22,60,120,210,92,160,242,115,57,33,15]
    for (idx,height) in bars.enumerated(){
        let x=CGFloat(512+(idx-5)*52),y=CGFloat(height)/2
        let p=NSBezierPath();p.lineCapStyle = .round;p.lineWidth=23
        p.move(to:.init(x:x,y:367-y));p.line(to:.init(x:x,y:367+y));p.stroke()
    }
    color(0xffffff,0.26).setStroke();edge.lineWidth=6;edge.stroke()
    NSGraphicsContext.restoreGraphicsState()
    let name="icon_\(side)x\(side)"+(scale==2 ? "@2x":"")+".png"
    try pixels.representation(using:.png,properties:[:])!.write(to:dir.appendingPathComponent(name))
 }
}
