import AppKit

// Renders an opaque 1024×1024 app icon (no alpha, as the App Store requires):
// Cosmic Violet gradient + "MU" wordmark.
let px = 1024
guard let rep = NSBitmapImageRep(
    bitmapDataPlanes: nil, pixelsWide: px, pixelsHigh: px,
    bitsPerSample: 8, samplesPerPixel: 3, hasAlpha: false, isPlanar: false,
    colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0
) else { exit(1) }

NSGraphicsContext.saveGraphicsState()
NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
let size = CGFloat(px)

let grad = NSGradient(colors: [
    NSColor(red: 0.545, green: 0.361, blue: 0.965, alpha: 1), // #8b5cf6
    NSColor(red: 0.227, green: 0.047, blue: 0.639, alpha: 1), // #3a0ca3
])!
grad.draw(in: NSRect(x: 0, y: 0, width: size, height: size), angle: -55)

let para = NSMutableParagraphStyle(); para.alignment = .center
let attrs: [NSAttributedString.Key: Any] = [
    .font: NSFont.systemFont(ofSize: 470, weight: .black),
    .foregroundColor: NSColor.white,
    .paragraphStyle: para,
]
let s = NSAttributedString(string: "MU", attributes: attrs)
let ts = s.size()
s.draw(in: NSRect(x: 0, y: (size - ts.height) / 2 - 10, width: size, height: ts.height))

NSGraphicsContext.restoreGraphicsState()

guard let png = rep.representation(using: .png, properties: [:]) else { exit(1) }
try! png.write(to: URL(fileURLWithPath: CommandLine.arguments[1]))
print("wrote opaque icon: \(CommandLine.arguments[1])")
