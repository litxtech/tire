/**
 * Supabase Realtime kanal konusu (topic) üretir.
 *
 * realtime-js aynı topic ile `client.channel()` çağrıldığında YENİ kanal oluşturmaz,
 * mevcut kanalı döndürür. O kanal zaten `subscribe()` edilmişse (joined/joining)
 * üzerine `.on('postgres_changes', …)` eklemek
 * "cannot add `postgres_changes` callbacks … after `subscribe()`" hatasıyla çöker.
 * Ekranlar arası geçiş, odağa dönme (useFocusEffect) ve Fast Refresh bu yeniden
 * kullanımı tetikleyebildiği için — `removeChannel` asenkron çalışır — her
 * abonelik kendi benzersiz konusunu alır. Konu adı yalnızca istemci tarafındadır;
 * sunucu aboneliğini topic değil, postgres_changes bağları (tablo/filtre) belirler.
 */
let generation = 0;

export function realtimeTopic(base: string): string {
  generation += 1;
  return `${base}:${Date.now().toString(36)}${generation.toString(36)}`;
}
