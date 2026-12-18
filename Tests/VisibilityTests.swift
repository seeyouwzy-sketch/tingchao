import AppKit
import WebKit

// Render the built resources offscreen. No conversation, screen capture or audio.
let app = NSApplication.shared
app.setActivationPolicy(.prohibited)
let bundle = CommandLine.arguments.dropFirst().first ?? "build/听潮.app"
let root = URL(fileURLWithPath: bundle).appendingPathComponent("Contents/Resources/Web")
let config = WKWebViewConfiguration()
config.websiteDataStore = .nonPersistent()
config.userContentController.addUserScript(WKUserScript(
    source: "window.tideWorld={theme:'galaxy',origin:1797378550,phase:10,offset:35}",
    injectionTime: .atDocumentStart, forMainFrameOnly: true))
let web = WKWebView(frame: CGRect(x: 0, y: 0, width: 720, height: 1280), configuration: config)

let check = """
if (!gl) throw Error(window.oceanError || 'WebGL missing')
while (chartPending) await new Promise(resolve => setTimeout(resolve, 40))
if (!chartReady) throw Error(window.chartErrorMessage || 'Missing panorama')
const results = []
for (const [w,h] of [[720,1280],[1280,720]]) {
  cv.width=w
  cv.height=h
  gl.viewport(0,0,w,h)
  // Read the nearest fifth of the sea, including the right side of a wide rail.
  for (const space of [0,.5,1]) {
    renderSea(world.origin+1,.66,space,space,.44,.12)
    const pixels=new Uint8Array(w*h/5*4)
    gl.readPixels(0,0,w,h/5,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
    let sum=0, squares=0, count=0
    for (let i=0; i<pixels.length; i+=4) {
      if (w>h && i/4%w<w/2) continue
      const y=.2126*pixels[i]+.7152*pixels[i+1]+.0722*pixels[i+2]
      sum+=y
      squares+=y*y
      count++
    }
    const mean=sum/count, contrast=Math.sqrt(squares/count-mean*mean)
    if (!(mean>15 && contrast>4)) throw Error('Lost wave detail: '+[w,h,space,mean,contrast])
    results.push(mean.toFixed(1))
  }
}
// The wide moonlit scene must retain the sea and sky behind the reading
// column. Use a fixed moon phase and weather, before text is composited.
setSceneTheme('moon')
world.origin=1797575847
world.phase=20
lastThemeTime=null
renderSea(world.origin,.4,0,0,.15,.1)
const half=cv.width/2, height=cv.height
const right=new Uint8Array(half*height*4)
gl.readPixels(half,0,half,height,gl.RGBA,gl.UNSIGNED_BYTE,right)
let sum=0
for(let i=0;i<right.length;i+=4) sum+=right[i]+right[i+1]+right[i+2]
const meanRGB=sum/(half*height*3)
if (themeMix!==0 || meanRGB<40) throw Error('Moon reading column too dark: '+meanRGB)
results.push('moon right '+meanRGB.toFixed(1))
// Scrub the actual opacity curves without relying on wall-clock frame pacing.
const layers=[reader.box,caption]
const opacity=el=>Number(getComputedStyle(el).opacity)
let floor=1
for (const view of ['free','lines']) {
  layers.forEach(opacity)
  stage.dataset.view=view
  const transitions=layers.flatMap(el=>el.getAnimations())
  for (const transition of transitions) transition.pause()
  for (let t=0;t<=1200;t+=20) {
    for (const transition of transitions) transition.currentTime=t
    floor=Math.min(floor,Math.max(...layers.map(opacity)))
  }
  for (const transition of transitions) transition.finish()
  if (opacity(view==='free'?caption:reader.box)<.99) throw Error('Missing '+view)
}
if (floor<.35) throw Error('Both text layers faded: '+floor)
return 'sea '+results.join(', ')+' / strongest text layer min '+floor.toFixed(2)
"""
class Probe: NSObject, WKNavigationDelegate {
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        webView.callAsyncJavaScript(check, arguments: [:], in: nil, in: .page) { result in
            switch result {
            case .success(let message): print("OK", message); exit(0)
            case .failure(let error): print((error as NSError).userInfo); exit(1)
            }
        }
    }
}
let probe = Probe()
web.navigationDelegate = probe
web.loadFileURL(root.appendingPathComponent("index.html"), allowingReadAccessTo: root)
DispatchQueue.main.asyncAfter(deadline: .now()+15) { print("Timed out loading scene"); exit(1) }
app.run()
