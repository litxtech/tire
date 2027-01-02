package expo.modules.sigovideoeffects

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import io.livekit.reactnative.webrtc.videoEffects.ProcessorProvider
import io.livekit.reactnative.webrtc.videoEffects.VideoFrameProcessorFactoryInterface

/**
 * Goruntulu gorusme kamera akisina uygulanan renk efektlerini
 * @livekit/react-native-webrtc fork'unun ad-tabanli isleyici kayitlarina
 * (io.livekit.reactnative.webrtc.videoEffects.ProcessorProvider) ekler.
 *
 * `syncEffects` canli katalogdan gelen yeni efektleri ve guncellenmis
 * spesifikasyonlari derleme olmadan devreye alir. Efektin parcaya uygulanmasi
 * JS tarafinda MediaStreamTrack._setVideoEffects([name]) ile yapilir.
 */
class SigoVideoEffectsModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("SigoVideoEffects")

    OnCreate {
      EffectRegistry.registerDefaults()
    }

    Function("registerEffects") {
      EffectRegistry.registerDefaults()
      true
    }

    Function("syncEffects") { payload: String ->
      EffectRegistry.sync(payload)
    }
  }
}

private object EffectRegistry {
  private val lock = Any()
  private var done = false
  private val registered = HashSet<String>()

  fun registerDefaults() {
    synchronized(lock) {
      if (!done) {
        done = true
        try {
          for (name in EffectSpecs.PRESETS.keys) {
            registerNameLocked(name)
          }
        } catch (t: Throwable) {
          // Eski/yeni webrtc derlemesinde videoEffects API'si yoksa efektler
          // sessizce devre disi kalir; cagri tarafi unsupported doner.
          done = false
          registered.clear()
        }
      }
    }
  }

  fun sync(payload: String): Boolean {
    val names = EffectSpecs.replaceFromJson(payload) ?: return false
    synchronized(lock) {
      if (!done) {
        done = true
      }
      return try {
        for (name in names) {
          if (!registered.contains(name)) registerNameLocked(name)
        }
        true
      } catch (t: Throwable) {
        false
      }
    }
  }

  private fun registerNameLocked(name: String) {
    ProcessorProvider.addProcessor(
      name,
      VideoFrameProcessorFactoryInterface { ColorLutProcessor(name) }
    )
    registered.add(name)
  }
}
