package expo.modules.sigointegrity

import android.content.Context
import com.google.android.play.core.integrity.IntegrityManagerFactory
import com.google.android.play.core.integrity.IntegrityTokenRequest
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Play Integrity (klasik istek) köprüsü.
 *
 * Yalnızca token üretir; doğrulama SUNUCUDA yapılır (cloudflare/src/integrity.ts).
 * İstemci yanıtına asla güvenilmez: token Google tarafından imzalanır ve sadece
 * Play Integrity API'si çözebilir.
 *
 * Klasik akış bilinçli tercih: Google Cloud proje numarası ve Play Console
 * "link Cloud project" adımı gerektirmez (standard akış gerekir). Ödül/iddia
 * gibi seyrek ve yüksek değerli işlemler için önerilen kanal da budur.
 *
 * Hata durumları (Play servisi yok, cihaz sertifikasız, ağ hatası) reject olarak
 * döner; çağıran taraf "bilinmeyen" kabul edip akışı kırmamalıdır.
 */
class SigoPlayIntegrityModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("SigoPlayIntegrity")

    Function("isSupported") {
      // Play Integrity yalnızca Google Play servisli Android cihazlarda çalışır.
      true
    }

    // Kurulumun kaynağı: güncelleme ekranı, Play dışından kurulan cihazlarda
    // (Huawei, APK) Play bağlantısı yerine web indirme adresini açsın diye.
    Function("getInstallInfo") {
      val pm = context.packageManager
      val installer: String? =
        try {
          if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.R) {
            pm.getInstallSourceInfo(context.packageName).installingPackageName
          } else {
            @Suppress("DEPRECATION")
            pm.getInstallerPackageName(context.packageName)
          }
        } catch (error: Throwable) {
          null
        }
      val playStore: Boolean =
        try {
          @Suppress("DEPRECATION")
          pm.getPackageInfo("com.android.vending", 0)
          true
        } catch (error: Throwable) {
          false
        }
      mapOf("installer" to installer, "playStore" to playStore)
    }

    AsyncFunction("requestIntegrityTokenAsync") { nonce: String, promise: Promise ->
      if (nonce.isBlank()) {
        promise.reject("INVALID_NONCE", "nonce must not be empty", null)
        return@AsyncFunction
      }
      try {
        val manager = IntegrityManagerFactory.create(context.applicationContext)
        val request = IntegrityTokenRequest.builder().setNonce(nonce).build()
        manager
          .requestIntegrityToken(request)
          .addOnSuccessListener { response -> promise.resolve(response.token()) }
          .addOnFailureListener { error ->
            promise.reject(
              "INTEGRITY_TOKEN_FAILED",
              error.message ?: error.javaClass.simpleName,
              error
            )
          }
      } catch (error: Throwable) {
        promise.reject("INTEGRITY_TOKEN_THROW", error.message ?: "unavailable", error)
      }
    }
  }
}
