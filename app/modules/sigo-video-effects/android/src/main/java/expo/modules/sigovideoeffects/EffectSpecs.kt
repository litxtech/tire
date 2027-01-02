package expo.modules.sigovideoeffects

import org.json.JSONArray
import org.json.JSONObject

/**
 * Kamera efektinin renk donusumu (Y/U/V duzlemleri).
 * Ayni matematik JS katalogu (effectCatalog.ts) ve iOS CoreImage tarafinda
 * (SigoEffectSpec.swift) da uygulanir; boylece efektler tum platformlarda
 * ayni gorunur ve canli katalogdan derleme olmadan eklenebilir.
 */
data class EffectSpec(
  val yScale: Double,
  val yOffset: Double,
  val uScale: Double,
  val uOffset: Double,
  val vScale: Double,
  val vOffset: Double,
  val gamma: Double = 1.0,
  val solarize: Double = 0.0,
  val posterize: Int = 0
)

object EffectSpecs {
  private val ID_PATTERN = Regex("^[a-z][a-z0-9_-]{0,31}$")

  private fun spec(
    yScale: Double,
    yOffset: Double,
    uScale: Double,
    uOffset: Double,
    vScale: Double,
    vOffset: Double,
    gamma: Double = 1.0,
    solarize: Double = 0.0,
    posterize: Int = 0
  ) = EffectSpec(yScale, yOffset, uScale, uOffset, vScale, vOffset, gamma, solarize, posterize)

  val IDENTITY = spec(1.0, 0.0, 1.0, 0.0, 1.0, 0.0)

  /**
   * Eski derlemede hazir gelen 12 efektin ayni degerleri. Canli katalog
   * senkronize edildiginde bu tablo guncel spesifikasyonlarla degistirilir.
   */
  val PRESETS: Map<String, EffectSpec> = mapOf(
    "warm" to spec(1.03, 4.0, 1.0, -10.0, 1.06, 10.0),
    "cool" to spec(1.03, 2.0, 1.08, 10.0, 1.0, -10.0),
    "vivid" to spec(1.12, -10.0, 1.42, 0.0, 1.42, 0.0),
    "pastel" to spec(0.86, 18.0, 0.52, 0.0, 0.52, 0.0),
    "mono" to spec(1.10, -10.0, 0.0, 0.0, 0.0, 0.0),
    "cinema" to spec(1.16, -16.0, 0.86, 3.0, 0.86, -5.0),
    "golden" to spec(1.06, 8.0, 0.94, -16.0, 1.12, 18.0),
    "noir" to spec(1.38, -42.0, 0.0, 0.0, 0.0, 0.0),
    "retro" to spec(0.94, 12.0, 0.78, 8.0, 0.88, -6.0),
    "neon" to spec(1.18, -8.0, 1.78, 0.0, 1.78, 0.0),
    "ice" to spec(1.04, 6.0, 1.22, 14.0, 0.92, -12.0),
    "soft" to spec(0.92, 16.0, 0.66, 0.0, 0.66, 0.0)
  )

  @Volatile
  private var specs: Map<String, EffectSpec> = PRESETS

  fun get(name: String): EffectSpec = specs[name] ?: PRESETS[name] ?: IDENTITY

  fun allNames(): Set<String> = specs.keys

  /** JS'den gelen JSON diziyle efekt spesifikasyonlarini atomik olarak degistirir. */
  fun replaceFromJson(payload: String): Set<String>? {
    return try {
      val array = JSONArray(payload)
      val next = HashMap<String, EffectSpec>(PRESETS)
      for (index in 0 until array.length()) {
        val obj = array.optJSONObject(index) ?: continue
        val id = obj.optString("id", "").trim()
        if (!ID_PATTERN.matches(id) || id == "none") continue
        parseSpec(obj)?.let { next[id] = it }
      }
      if (next.isEmpty()) return null
      specs = next
      next.keys
    } catch (t: Throwable) {
      null
    }
  }

  private fun parseSpec(obj: JSONObject): EffectSpec? {
    val coreKeys = arrayOf("yScale", "yOffset", "uScale", "uOffset", "vScale", "vOffset")
    if (coreKeys.none { obj.opt(it) is Number }) return null
    fun read(key: String, fallback: Double): Double {
      val value = obj.opt(key)
      return if (value is Number && value.toDouble().isFinite()) value.toDouble() else fallback
    }
    val solarizeRaw = Math.round(read("solarize", 0.0).coerceIn(0.0, 255.0)).toInt()
    val solarize = if (solarizeRaw < 1) 0 else solarizeRaw
    val posterizeRaw = Math.round(read("posterize", 0.0).coerceIn(0.0, 16.0)).toInt()
    val posterize = if (posterizeRaw < 2) 0 else posterizeRaw
    return EffectSpec(
      yScale = read("yScale", 1.0).coerceIn(-2.5, 3.0),
      yOffset = read("yOffset", 0.0).coerceIn(-255.0, 255.0),
      uScale = read("uScale", 1.0).coerceIn(-2.5, 3.0),
      uOffset = read("uOffset", 0.0).coerceIn(-255.0, 255.0),
      vScale = read("vScale", 1.0).coerceIn(-2.5, 3.0),
      vOffset = read("vOffset", 0.0).coerceIn(-255.0, 255.0),
      gamma = read("gamma", 1.0).coerceIn(0.3, 3.0),
      solarize = solarize.toDouble(),
      posterize = posterize
    )
  }
}
