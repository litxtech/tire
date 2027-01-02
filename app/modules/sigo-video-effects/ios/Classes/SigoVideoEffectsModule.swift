import ExpoModulesCore
import Foundation
import LiveKitWebRTC
import livekit_react_native_webrtc

/// Goruntulu gorusme kamera akisina uygulanan CoreImage renk efektlerini
/// LiveKit RN WebRTC fork'unun ad-tabanli isleyici kayitlarina
/// (LKRNProcessorProvider) ekler. Kayit idempotenttir; `syncEffects` canli
/// katalogdaki yeni efektleri ve guncellenmis spesifikasyonlari derleme
/// olmadan devreye alir.
public class SigoVideoEffectsModule: Module {
  public func definition() -> ModuleDefinition {
    Name("SigoVideoEffects")

    OnCreate {
      SigoEffectRegistry.register()
    }

    Function("registerEffects") {
      SigoEffectRegistry.register()
      return true
    }

    Function("syncEffects") { (payload: String) -> Bool in
      return SigoEffectRegistry.sync(payload)
    }
  }
}

enum SigoEffectRegistry {
  private static var registered = Set<String>()
  private static let lock = NSLock()

  static func register() {
    register(names: SigoEffectStore.shared.allNames())
  }

  static func sync(_ payload: String) -> Bool {
    guard let parsed = SigoEffectSpec.parseArray(payload) else { return false }
    let names = SigoEffectStore.shared.replace(with: parsed)
    register(names: names)
    return true
  }

  private static func register(names: Set<String>) {
    lock.lock()
    defer { lock.unlock() }
    for name in names where !registered.contains(name) {
      let processor: NSObject = SigoCIProcessor(effect: name)
      let selector = NSSelectorFromString("addProcessor:forName:")
      _ = (LKRNProcessorProvider.self as AnyObject).perform(selector, with: processor, with: name)
      registered.insert(name)
    }
  }
}
