import Foundation

/// Kamera efektinin renk donusumu. Ayni matematik Android (EffectSpecs.kt) ve
/// JS katalogunda (effectCatalog.ts) uygulanir; boylece efektler canli
/// katalogdan derleme olmadan eklenebilir ve platformlar ayni gorunur.
struct SigoEffectSpec: Equatable {
  let yScale: Double
  let yOffset: Double
  let uScale: Double
  let uOffset: Double
  let vScale: Double
  let vOffset: Double
  let gamma: Double
  let solarize: Double
  let posterize: Int

  static let identity = SigoEffectSpec(
    yScale: 1, yOffset: 0,
    uScale: 1, uOffset: 0,
    vScale: 1, vOffset: 0,
    gamma: 1, solarize: 0, posterize: 0
  )

  static let builtinDefaults: [String: SigoEffectSpec] = [
    "warm": SigoEffectSpec(yScale: 1.03, yOffset: 4, uScale: 1.0, uOffset: -10, vScale: 1.06, vOffset: 10, gamma: 1, solarize: 0, posterize: 0),
    "cool": SigoEffectSpec(yScale: 1.03, yOffset: 2, uScale: 1.08, uOffset: 10, vScale: 1.0, vOffset: -10, gamma: 1, solarize: 0, posterize: 0),
    "vivid": SigoEffectSpec(yScale: 1.12, yOffset: -10, uScale: 1.42, uOffset: 0, vScale: 1.42, vOffset: 0, gamma: 1, solarize: 0, posterize: 0),
    "pastel": SigoEffectSpec(yScale: 0.86, yOffset: 18, uScale: 0.52, uOffset: 0, vScale: 0.52, vOffset: 0, gamma: 1, solarize: 0, posterize: 0),
    "mono": SigoEffectSpec(yScale: 1.10, yOffset: -10, uScale: 0, uOffset: 0, vScale: 0, vOffset: 0, gamma: 1, solarize: 0, posterize: 0),
    "cinema": SigoEffectSpec(yScale: 1.16, yOffset: -16, uScale: 0.86, uOffset: 3, vScale: 0.86, vOffset: -5, gamma: 1, solarize: 0, posterize: 0),
    "golden": SigoEffectSpec(yScale: 1.06, yOffset: 8, uScale: 0.94, uOffset: -16, vScale: 1.12, vOffset: 18, gamma: 1, solarize: 0, posterize: 0),
    "noir": SigoEffectSpec(yScale: 1.38, yOffset: -42, uScale: 0, uOffset: 0, vScale: 0, vOffset: 0, gamma: 1, solarize: 0, posterize: 0),
    "retro": SigoEffectSpec(yScale: 0.94, yOffset: 12, uScale: 0.78, uOffset: 8, vScale: 0.88, vOffset: -6, gamma: 1, solarize: 0, posterize: 0),
    "neon": SigoEffectSpec(yScale: 1.18, yOffset: -8, uScale: 1.78, uOffset: 0, vScale: 1.78, vOffset: 0, gamma: 1, solarize: 0, posterize: 0),
    "ice": SigoEffectSpec(yScale: 1.04, yOffset: 6, uScale: 1.22, uOffset: 14, vScale: 0.92, vOffset: -12, gamma: 1, solarize: 0, posterize: 0),
    "soft": SigoEffectSpec(yScale: 0.92, yOffset: 16, uScale: 0.66, uOffset: 0, vScale: 0.66, vOffset: 0, gamma: 1, solarize: 0, posterize: 0)
  ]

  static func parseArray(_ payload: String) -> [String: SigoEffectSpec]? {
    guard let data = payload.data(using: .utf8),
          let raw = try? JSONSerialization.jsonObject(with: data),
          let items = raw as? [[String: Any]] else {
      return nil
    }
    var parsed: [String: SigoEffectSpec] = [:]
    for item in items {
      guard let rawId = item["id"] as? String else { continue }
      let id = rawId.trimmingCharacters(in: .whitespacesAndNewlines)
      if id == "none" { continue }
      guard id.range(of: "^[a-z][a-z0-9_-]{0,31}$", options: .regularExpression) != nil else { continue }
      if let spec = parseSpec(item) {
        parsed[id] = spec
      }
    }
    return parsed
  }

  private static func parseSpec(_ obj: [String: Any]) -> SigoEffectSpec? {
    let coreKeys = ["yScale", "yOffset", "uScale", "uOffset", "vScale", "vOffset"]
    guard coreKeys.contains(where: { obj[$0] is NSNumber }) else { return nil }
    func read(_ key: String, _ fallback: Double) -> Double {
      guard let number = obj[key] as? NSNumber else { return fallback }
      let value = number.doubleValue
      return value.isFinite ? value : fallback
    }
    let solarizeRaw = min(max(read("solarize", 0).rounded(), 0), 255)
    let solarize = solarizeRaw < 1 ? 0 : solarizeRaw
    let posterizeRaw = min(max(read("posterize", 0).rounded(), 0), 16)
    let posterize = posterizeRaw < 2 ? 0 : Int(posterizeRaw)
    return SigoEffectSpec(
      yScale: min(max(read("yScale", 1), -2.5), 3),
      yOffset: min(max(read("yOffset", 0), -255), 255),
      uScale: min(max(read("uScale", 1), -2.5), 3),
      uOffset: min(max(read("uOffset", 0), -255), 255),
      vScale: min(max(read("vScale", 1), -2.5), 3),
      vOffset: min(max(read("vOffset", 0), -255), 255),
      gamma: min(max(read("gamma", 1), 0.3), 3),
      solarize: solarize,
      posterize: posterize
    )
  }
}

/// Tum isleyici ornekleri ayni guncel spesifikasyonu okur; kilit ile korunur.
final class SigoEffectStore {
  static let shared = SigoEffectStore()

  private let lock = NSLock()
  private var specs: [String: SigoEffectSpec] = SigoEffectSpec.builtinDefaults

  func allNames() -> Set<String> {
    lock.lock()
    defer { lock.unlock() }
    return Set(specs.keys)
  }

  func spec(for name: String) -> SigoEffectSpec {
    lock.lock()
    defer { lock.unlock() }
    return specs[name] ?? SigoEffectSpec.builtinDefaults[name] ?? .identity
  }

  func replace(with parsed: [String: SigoEffectSpec]) -> Set<String> {
    lock.lock()
    defer { lock.unlock() }
    var next = SigoEffectSpec.builtinDefaults
    for (name, spec) in parsed {
      next[name] = spec
    }
    specs = next
    return Set(next.keys)
  }
}
