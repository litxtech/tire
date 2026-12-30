package expo.modules.sigocallnotifications

import android.app.NotificationManager
import android.content.Context
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Android'de native tam ekran gelen çağrı bildiriminin durumunu JS'e açar.
 *
 * `SigoFirebaseMessagingService` gelen aramada özel bir tam ekran bildirim
 * gösterir ve zili kanal sesiyle çalar. Bildirim hâlâ görünürken JS tarafının
 * aynı zili ikinci kez çalmasını engellemek ve kullanıcı butona bastığı anda
 * native zili hemen susturabilmek için bu köprü kullanılır.
 *
 * Tercih dosyası adı ve anahtarları SigoFirebaseMessagingService ile aynı
 * olmalıdır (ayrı gradle kütüphaneleri oldukları için sabit metin tutulur).
 */
class SigoCallNotificationsModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private fun prefs() =
    context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

  private fun notificationManager(): NotificationManager? =
    context.applicationContext.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager

  override fun definition() = ModuleDefinition {
    Name("SigoCallNotifications")

    // Native zil bildirimi gerçekten görünüyorsa çağrı kimliğini döner; bildirim
    // silinmiş/zaman aşımına uğramışsa bayat kaydı temizleyip null döner.
    AsyncFunction("getRingingCallId") {
      val prefs = prefs()
      val callId = prefs.getString(PREF_RINGING_CALL_ID, null)?.trim().orEmpty()
      if (callId.isEmpty()) {
        null
      } else {
        val notificationId = prefs.getInt(PREF_LAST_NOTIFICATION_ID, Int.MIN_VALUE)
        val active = notificationId != Int.MIN_VALUE &&
          notificationManager()?.activeNotifications?.any { it.id == notificationId } == true
        if (!active) {
          prefs.edit().remove(PREF_RINGING_CALL_ID).apply()
          null
        } else {
          callId
        }
      }
    }

    // Native zil bildirimini kapatır (sesi de keser). callId verilmişse yalnızca
    // o çağrıya ait bildirim kapatılır; farklı bir çağrı çalıyorsa dokunulmaz.
    AsyncFunction("dismissRingingCall") { callId: String? ->
      val prefs = prefs()
      val storedCall = prefs.getString(PREF_RINGING_CALL_ID, null)?.trim().orEmpty()
      val target = callId?.trim().orEmpty()
      if (target.isNotEmpty() && storedCall.isNotEmpty() && storedCall != target) {
        return@AsyncFunction false
      }
      val notificationId = prefs.getInt(PREF_LAST_NOTIFICATION_ID, Int.MIN_VALUE)
      prefs.edit()
        .remove(PREF_LAST_NOTIFICATION_ID)
        .remove(PREF_RINGING_CALL_ID)
        .apply()
      if (notificationId == Int.MIN_VALUE) return@AsyncFunction false
      val manager = notificationManager() ?: return@AsyncFunction false
      manager.cancel(notificationId)
      true
    }
  }

  companion object {
    private const val PREFS_NAME = "sigo_incoming_call"
    private const val PREF_LAST_NOTIFICATION_ID = "last_notification_id"
    private const val PREF_RINGING_CALL_ID = "ringing_call_id"
  }
}
