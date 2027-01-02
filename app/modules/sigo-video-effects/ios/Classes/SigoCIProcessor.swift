import AVFoundation
import CoreImage
import CoreVideo
import Foundation
import LiveKitWebRTC
import livekit_react_native_webrtc

/// Adlandirilmis CoreImage renk efekti; LKRNProcessorProvider kayitlarina
/// eklenir ve kamera kadrajina JS tarafindaki
/// MediaStreamTrack._setVideoEffects([name]) cagrisiyla baglanir.
///
/// iOS tarafi (fork'taki LKRNProcessorProvider) fabrika degil TEK ornek saklar;
/// bu yuzden tampon havuzu ve renk kubu onbellegi kilitlerle korunur.
/// Renk donusumu Android ve JS kataloguyla ayni YUV matematigini kullanan
/// 32x32x32 CIColorCube ile yapilir; boylece yeni efektler derleme olmadan
/// canli katalogdan eklenebilir.
final class SigoCIProcessor: NSObject, LKRNVideoFrameProcessorDelegate {
  private static let context = CIContext(options: [.cacheIntermediates: false])
  private static let cubeDimension = 32

  private let effect: String

  private let poolLock = NSLock()
  private var pool: CVPixelBufferPool?
  private var poolWidth = 0
  private var poolHeight = 0

  private let cubeLock = NSLock()
  private var cachedSpec: SigoEffectSpec?
  private var cachedCubeData: Data?

  init(effect: String) {
    self.effect = effect
    super.init()
  }

  func capturer(_ capturer: LKRTCVideoCapturer, didCapture frame: LKRTCVideoFrame) -> LKRTCVideoFrame {
    let spec = SigoEffectStore.shared.spec(for: effect)
    guard let cubeData = cubeData(for: spec) else { return frame }
    guard let cvBuffer = frame.buffer as? LKRTCCVPixelBuffer else { return frame }
    let source = cvBuffer.pixelBuffer
    let width = CVPixelBufferGetWidth(source)
    let height = CVPixelBufferGetHeight(source)
    guard let output = dequeueOutput(width: width, height: height) else { return frame }
    guard let filter = CIFilter(name: "CIColorCube") else { return frame }

    let ci = CIImage(cvPixelBuffer: source)
    filter.setValue(ci, forKey: kCIInputImageKey)
    filter.setValue(cubeData as NSData, forKey: "inputCubeData")
    filter.setValue(NSNumber(value: Self.cubeDimension), forKey: "inputCubeDimension")
    guard let image = filter.outputImage else { return frame }
    let result = image.cropped(to: ci.extent)
    Self.context.render(result, to: output)

    let buffer = LKRTCCVPixelBuffer(pixelBuffer: output)
    return LKRTCVideoFrame(buffer: buffer, rotation: frame.rotation, timeStampNs: frame.timeStampNs)
  }

  private func cubeData(for spec: SigoEffectSpec) -> Data? {
    cubeLock.lock()
    defer { cubeLock.unlock() }
    if cachedSpec == spec, let data = cachedCubeData {
      return data
    }
    guard let generated = Self.makeCubeData(spec: spec) else { return nil }
    cachedSpec = spec
    cachedCubeData = generated
    return generated
  }

  private func dequeueOutput(width: Int, height: Int) -> CVPixelBuffer? {
    poolLock.lock()
    defer { poolLock.unlock() }
    if pool == nil || poolWidth != width || poolHeight != height {
      pool = nil
      let attrs: [String: Any] = [
        kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_420YpCbCr8BiPlanarFullRange,
        kCVPixelBufferWidthKey as String: width,
        kCVPixelBufferHeightKey as String: height,
        kCVPixelBufferIOSurfacePropertiesKey as String: [:]
      ]
      var newPool: CVPixelBufferPool?
      guard CVPixelBufferPoolCreate(kCFAllocatorDefault, nil, attrs as CFDictionary, &newPool) == kCVReturnSuccess,
            let newPool else { return nil }
      pool = newPool
      poolWidth = width
      poolHeight = height
    }
    var buffer: CVPixelBuffer?
    guard CVPixelBufferPoolCreatePixelBuffer(kCFAllocatorDefault, pool!, &buffer) == kCVReturnSuccess,
          let buffer else { return nil }
    return buffer
  }

  private static func makeCubeData(spec: SigoEffectSpec) -> Data? {
    let dim = cubeDimension
    let total = dim * dim * dim * 4
    var values = [Float](repeating: 0, count: total)
    var offset = 0
    for bIndex in 0..<dim {
      let b = Double(bIndex) / Double(dim - 1) * 255.0
      for gIndex in 0..<dim {
        let g = Double(gIndex) / Double(dim - 1) * 255.0
        for rIndex in 0..<dim {
          let r = Double(rIndex) / Double(dim - 1) * 255.0
          let out = transform(r: r, g: g, b: b, spec: spec)
          values[offset] = out.0
          values[offset + 1] = out.1
          values[offset + 2] = out.2
          values[offset + 3] = 1
          offset += 4
        }
      }
    }
    return values.withUnsafeBufferPointer { buffer in
      Data(buffer: buffer)
    }
  }

  private static func clamp(_ value: Double, _ minValue: Double, _ maxValue: Double) -> Double {
    return min(max(value, minValue), maxValue)
  }

  private static func transform(
    r: Double,
    g: Double,
    b: Double,
    spec: SigoEffectSpec
  ) -> (Float, Float, Float) {
    let y = 0.299 * r + 0.587 * g + 0.114 * b
    let u = 128.0 - 0.168736 * r - 0.331264 * g + 0.5 * b
    let v = 128.0 + 0.5 * r - 0.418688 * g - 0.081312 * b

    var yOut = clamp((y * spec.yScale + 128.0 * (1.0 - spec.yScale) + spec.yOffset).rounded(), 0, 255)
    if spec.gamma != 1.0 {
      yOut = 255.0 * pow(clamp(yOut / 255.0, 0, 1), spec.gamma)
    }
    if spec.solarize > 0 && yOut >= spec.solarize {
      yOut = 255.0 - yOut
    }
    if spec.posterize >= 2 {
      let levels = Double(spec.posterize - 1)
      yOut = ((yOut * levels / 255.0).rounded()) * (255.0 / levels)
    }

    let uOut = clamp(u * spec.uScale + 128.0 * (1.0 - spec.uScale) + spec.uOffset, 0, 255)
    let vOut = clamp(v * spec.vScale + 128.0 * (1.0 - spec.vScale) + spec.vOffset, 0, 255)

    let red = clamp((yOut + 1.402 * (vOut - 128.0)).rounded(), 0, 255) / 255.0
    let green = clamp((yOut - 0.344136 * (uOut - 128.0) - 0.714136 * (vOut - 128.0)).rounded(), 0, 255) / 255.0
    let blue = clamp((yOut + 1.772 * (uOut - 128.0)).rounded(), 0, 255) / 255.0
    return (Float(red), Float(green), Float(blue))
  }
}
