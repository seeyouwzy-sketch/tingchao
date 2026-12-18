import AppKit
import WebKit

// Render the shipping scene offline. Finder supplies both icons and their labels.
let application = NSApplication.shared
application.setActivationPolicy(.prohibited)
let web = URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true).standardizedFileURL
let output = URL(fileURLWithPath: CommandLine.arguments[2], isDirectory: true).standardizedFileURL
let configuration = WKWebViewConfiguration()
configuration.websiteDataStore = .nonPersistent()
configuration.userContentController.addUserScript(WKUserScript(source: """
window.tideWorld = {theme:'moon', origin:1798051758, phase:20, offset:35}
window.requestAnimationFrame = () => 0
""", injectionTime: .atDocumentStart, forMainFrameOnly: true))
let view = WKWebView(frame: CGRect(x: 0, y: 0, width: 640, height: 400), configuration: configuration)
let paint = """
(() => {
  if (!gl) throw new Error(window.oceanError || "WebGL required")
  return [1,2].map(scale => {
    cv.width = 640 * scale
    cv.height = 400 * scale
    gl.viewport(0, 0, cv.width, cv.height)
    renderSea(world.origin, .38, 1, 1, .08, .05)
    const canvas = document.createElement("canvas")
    canvas.width = cv.width
    canvas.height = cv.height
    const ctx = canvas.getContext("2d", {alpha:false})
    ctx.drawImage(cv, 0, 0)
    ctx.scale(scale, scale)
    ctx.translate(320, 140)
    ctx.lineWidth = 2.6
    ctx.lineCap = ctx.lineJoin = "round"
    ctx.shadowColor = "rgba(3,12,31,.78)"
    ctx.shadowBlur = 6 * scale
    ctx.shadowOffsetY = 1.5 * scale
    const stroke = ctx.createLinearGradient(-51, 0, 49, 0)
    stroke.addColorStop(0, "rgba(216,234,255,.36)")
    stroke.addColorStop(.58, "rgba(233,244,255,.88)")
    stroke.addColorStop(1, "#fff")
    ctx.strokeStyle = stroke
    ctx.beginPath()
    ctx.moveTo(-51,0)
    ctx.lineTo(48,0)
    ctx.moveTo(34,-14)
    ctx.lineTo(48,0)
    ctx.lineTo(34,14)
    ctx.stroke()
    return canvas.toDataURL().split(",")[1]
  })
})()
"""
final class Renderer: NSObject, WKNavigationDelegate {
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        webView.evaluateJavaScript(paint) { value, error in
            guard let frames = value as? [String], frames.count == 2 else {
                print("Could not render backdrop", error as Any)
                exit(1)
            }
            do {
                for (frame, name) in zip(frames, ["Bay.png", "Bay@2x.png"]) {
                    guard let data = Data(base64Encoded: frame) else { exit(1) }
                    try data.write(to: output.appendingPathComponent(name), options: .atomic)
                }
                exit(0)
            } catch {
                print(error)
                exit(1)
            }
        }
    }
}
let delegate = Renderer()
view.navigationDelegate = delegate
view.loadFileURL(web.appendingPathComponent("index.html"), allowingReadAccessTo: web)
DispatchQueue.main.asyncAfter(deadline: .now() + 20) { exit(1) }
application.run()
